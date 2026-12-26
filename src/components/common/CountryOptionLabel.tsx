import { getCountryFlag } from '@/lib/countries';

export function CountryOptionLabel({ code, name, dialingCode }: { code: string; name: string; dialingCode?: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className="text-base leading-none" aria-hidden="true">
        {getCountryFlag(code)}
      </span>
      <span className="truncate">{name}</span>
      {dialingCode ? <span className="shrink-0 text-muted-foreground">· {dialingCode}</span> : null}
    </span>
  );
}
