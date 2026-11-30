import type { TocItem } from "@/server/markdown";

export function Toc({ items }: { items: TocItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm leading-6 text-muted-foreground">这一页没有小节。</p>;
  }
  return (
    <ul className="space-y-2 text-sm">
      {items.map((item) => (
        <li key={item.id} className={item.depth === 3 ? "pl-3" : undefined}>
          <a href={`#${item.id}`} className="text-muted-foreground hover:text-foreground">
            {item.text}
          </a>
        </li>
      ))}
    </ul>
  );
}
