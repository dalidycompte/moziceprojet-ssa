import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountryProvider, detectCountryByIp, useCountryLocation } from './CountryContext';

const mocks = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const updateEq = vi.fn();
  const update = vi.fn(() => ({ eq: updateEq }));
  const select = vi.fn(() => ({ eq: () => ({ maybeSingle }) }));
  const from = vi.fn(() => ({ select, update }));
  const rpc = vi.fn();
  const getUser = vi.fn();
  return { rpc, getUser, from, select, update, updateEq, maybeSingle };
});

vi.mock('@/db/supabase', () => ({
  supabase: {
    rpc: mocks.rpc,
    auth: { getUser: mocks.getUser },
    from: mocks.from,
  },
}));

function Probe() {
  const { countryCode, countryLoading } = useCountryLocation();
  return <div>{countryLoading ? 'loading' : countryCode}</div>;
}

function responseFor(url: string, body: string) {
  const isTrace = url.endsWith('/trace');
  return {
    ok: true,
    text: async () => body,
    json: async () => JSON.parse(body),
    // (isTrace n'est lu que pour la lisibilité des cas de test ci-dessous)
    _isTrace: isTrace,
  };
}

/** Simule les services GeoIP : clé = sous-chaîne d'URL, valeur = corps renvoyé (ou Error pour simuler une panne réseau). */
function stubGeoIp(handlers: Record<string, string | Error>) {
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    for (const [match, result] of Object.entries(handlers)) {
      if (url.includes(match)) {
        if (result instanceof Error) throw result;
        return responseFor(url, result);
      }
    }
    throw new Error(`URL non simulée : ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function setNavigatorLanguage(language: string) {
  Object.defineProperty(window.navigator, 'language', { value: language, configurable: true });
}

beforeEach(() => {
  window.localStorage.clear();
  setNavigatorLanguage('fr-FR');
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
  mocks.updateEq.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('detectCountryByIp', () => {
  it('utilise le pays renvoyé par le trace Cloudflare (premier service)', async () => {
    const fetchMock = stubGeoIp({ 'cloudflare.com': 'fl=1\nloc=SN\n' });
    await expect(detectCountryByIp()).resolves.toBe('SN');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('passe au service suivant quand le premier est en panne', async () => {
    stubGeoIp({
      'cloudflare.com': new Error('réseau coupé'),
      'api.country.is': JSON.stringify({ ip: '41.0.0.1', country: 'CI' }),
    });
    await expect(detectCountryByIp()).resolves.toBe('CI');
  });

  it('ignore les pays hors zone Mozice et continue la cascade', async () => {
    stubGeoIp({
      'cloudflare.com': 'fl=1\nloc=IT\n',
      'api.country.is': JSON.stringify({ country: 'FR' }),
      'ipwho.is': JSON.stringify({ success: true, country_code: 'CM' }),
    });
    await expect(detectCountryByIp()).resolves.toBe('CM');
  });

  it('retombe sur la langue du navigateur si tous les services GeoIP échouent', async () => {
    setNavigatorLanguage('fr-SN');
    stubGeoIp({
      'cloudflare.com': new Error('down'),
      'api.country.is': new Error('down'),
      'ipwho.is': new Error('down'),
      'ipapi.co': new Error('down'),
    });
    await expect(detectCountryByIp()).resolves.toBe('SN');
  });

  it('renvoie null si rien ne permet de détecter le pays (aucune supposition)', async () => {
    setNavigatorLanguage('fr');
    stubGeoIp({
      'cloudflare.com': new Error('down'),
      'api.country.is': new Error('down'),
      'ipwho.is': new Error('down'),
      'ipapi.co': new Error('down'),
    });
    await expect(detectCountryByIp()).resolves.toBeNull();
  });
});

describe('CountryProvider', () => {
  it('détecte le pays du visiteur anonyme et enregistre sa visite', async () => {
    stubGeoIp({ 'cloudflare.com': 'fl=1\nloc=SN\n' });
    render(<CountryProvider><Probe /></CountryProvider>);
    expect(await screen.findByText('SN')).toBeTruthy();
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('record_visitor_country', {
      p_country_code: 'SN',
      p_visitor_id: expect.any(String),
    }));
    // Visiteur anonyme : aucune écriture dans les profils.
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('corrige en arrière-plan un ancien cache « Congo » écrit par défaut', async () => {
    window.localStorage.setItem('mozice-country-choice-v1', JSON.stringify({
      code: 'CG', manual: false, savedAt: Date.now(),
    }));
    stubGeoIp({ 'cloudflare.com': 'fl=1\nloc=CI\n' });
    render(<CountryProvider><Probe /></CountryProvider>);
    expect(await screen.findByText('CI')).toBeTruthy();
  });

  it('respecte le choix manuel de l\'utilisateur sans re-détecter', async () => {
    window.localStorage.setItem('mozice-country-choice-v1', JSON.stringify({
      code: 'SN', manual: true, savedAt: Date.now(),
    }));
    const fetchMock = stubGeoIp({ 'cloudflare.com': 'fl=1\nloc=CM\n' });
    render(<CountryProvider><Probe /></CountryProvider>);
    expect(await screen.findByText('SN')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aligne le pays du profil d\'un utilisateur connecté sur le pays détecté', async () => {
    stubGeoIp({ 'cloudflare.com': 'fl=1\nloc=SN\n' });
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    mocks.maybeSingle.mockResolvedValue({ data: { country_code: 'CG' }, error: null });
    render(<CountryProvider><Probe /></CountryProvider>);
    expect(await screen.findByText('SN')).toBeTruthy();
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ country_code: 'SN' }));
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'user-1');
  });

  it('ne modifie pas le profil si le pays détecté est déjà celui du profil', async () => {
    stubGeoIp({ 'cloudflare.com': 'fl=1\nloc=SN\n' });
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    mocks.maybeSingle.mockResolvedValue({ data: { country_code: 'SN' }, error: null });
    render(<CountryProvider><Probe /></CountryProvider>);
    expect(await screen.findByText('SN')).toBeTruthy();
    await waitFor(() => expect(mocks.maybeSingle).toHaveBeenCalled());
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
