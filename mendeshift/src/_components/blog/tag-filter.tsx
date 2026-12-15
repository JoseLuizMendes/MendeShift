import Link from "next/link";

import type { Locale, TagCount } from "@/lib/blog";
import { localeHref } from "@/lib/navigation";

/**
 * Filtro por assunto: links (`?tag=`), sem estado no cliente. O índice lê o
 * searchParam no server e filtra. Coluna no desktop, faixa rolável no celular.
 */
export function TagFilter({
  tags,
  activeTag,
  locale,
  allLabel,
  label,
}: {
  tags: TagCount[];
  activeTag: string | null;
  locale: Locale;
  allLabel: string;
  label: string;
}) {
  if (tags.length === 0) return null;
  const base = localeHref("/blog", locale);
  const items = [
    { key: "__all", href: base, text: allLabel, active: activeTag === null },
    ...tags.map(({ tag }) => ({
      key: tag,
      href: `${base}?tag=${encodeURIComponent(tag)}`,
      text: tag,
      active: activeTag === tag,
    })),
  ];

  return (
    <nav aria-label={label}>
      <ul className="blog-filter">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className="blog-filter-link"
            >
              {item.text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
