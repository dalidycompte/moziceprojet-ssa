import { CountryFlag } from '@/components/common/CountryFlag';

/** Libellé pays : drapeau en image (visible partout) + nom + indicatif éventuel. */
export function CountryOptionLabel({ code, name, dialingCode }: { code: string; name: string; dialingCode?: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <CountryFlag code={code} name={name} />
      <span className="truncate">{name}</span>
      {dialingCode ? <span className="shrink-0 text-muted-foreground">· {dialingCode}</span> : null}
    </span>
  );
}
