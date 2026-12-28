import { notFound, redirect } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import {
  collections,
  findItem,
  isUnavailableSection,
  kindsFor,
  type Content,
  type ContentCollection,
  type Lang,
} from "./model";
import { hrefOf, itemPage, pageOf } from "./paths";
import { contentExists, hasContent } from "./public-api";
import { alternates, itemLd, itemSeo, ldJson, pages as copy, seo, type PageKey } from "./seo";
import { loadClubData, refreshClubData } from "./ssr-data";

const fixed = ["about", "join", "contact", "privacy", "feedback", "admin", "ask"];

export const isCollection = (page: string): page is ContentCollection =>
  collections.includes(page as ContentCollection);

function target(page: string): { kind?: ContentCollection; ref?: string | undefined } | undefined {
  const [first = "", ref, ...rest] = page.split("/");

  if (rest.length) return undefined;
  if (fixed.includes(first)) return ref === undefined ? {} : undefined;
  if (first === "f") return ref && slug.test(ref) ? {} : undefined;
  if (isCollection(first)) return { kind: first, ref };

  return undefined;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function loadPage(
  queryClient: QueryClient,
  lang: Lang,
  splat: string,
): Promise<{ item?: Content }> {
  const loaded = await loadClubData(queryClient);
  const page = pageOf(`/${splat}`);
  const found = target(page);

  if (!found) throw notFound();
  if (page === "ask" && lang === "en") throw notFound();

  const requested = `${lang === "en" ? "/en" : ""}/${splat.replace(/\/+$/, "")}`;
  const moveTo = (canonical: string) => {
    if (hrefOf(lang, canonical) !== requested)
      throw redirect({ href: hrefOf(lang, canonical), statusCode: 301 });
  };

  const { kind, ref } = found;

  if (!ref) moveTo(page);

  if (!kind || !loaded) return {};

  if (!ref) {
    if (!isUnavailableSection(kind, loaded.data, loaded.settings)) return {};
    if (kind === "members" && loaded.settings?.teamVisible === false) throw notFound();

    const exists = await hasContent(kind).catch(() => undefined);

    if (exists === false) throw notFound();

    if (exists === undefined) return {};

    const fresh = await refreshClubData(queryClient);

    if (fresh && isUnavailableSection(kind, fresh.data, fresh.settings)) throw notFound();

    return {};
  }

  let hit = findItem(loaded.data, kind, ref);

  if (!hit) {
    if (!uuid.test(ref) && !slug.test(ref)) throw notFound();

    const exists = await contentExists(ref, kindsFor(kind)).catch(() => undefined);

    if (exists === false) throw notFound();

    if (exists === undefined) return {};

    const fresh = await refreshClubData(queryClient);

    if (!fresh) return {};

    hit = findItem(fresh.data, kind, ref);

    if (!hit) throw notFound();
  }

  if (hit.kind === "members" && hit.item.profileEnabled === false) throw notFound();

  moveTo(itemPage(hit.kind, hit.item, loaded.data));

  return { item: hit.item };
}

export function pageHead(
  lang: Lang,
  splat: string,
  missing: boolean,
  loaderData: { item?: Content } | undefined,
) {
  const page = pageOf(`/${splat}`);
  const first = page.split("/")[0] ?? "";
  const path = hrefOf(lang, page);

  if (!missing && loaderData?.item) {
    const member = first === "members";

    return {
      meta: [
        ...itemSeo(loaderData.item, lang, path, member),
        ...(member ? [] : [ldJson(itemLd(loaderData.item, lang, path))]),
      ],
      links: member ? [] : alternates(lang, page),
    };
  }

  const key: PageKey = missing || !Object.hasOwn(copy, first) ? "missing" : (first as PageKey);
  const noindex =
    key === "missing" || key === "admin" || key === "ask" || key === "feedback" || key === "f";

  return {
    meta: seo({
      lang,
      title: copy[key][lang].title,
      description: copy[key][lang].description,
      path,
      noindex,
    }),
    links: noindex ? [] : alternates(lang, page),
  };
}

export function homeHead(lang: Lang) {
  return {
    meta: seo({
      lang,
      title: copy.home[lang].title,
      description: copy.home[lang].description,
      path: hrefOf(lang, ""),
    }),
    links: alternates(lang, ""),
  };
}
