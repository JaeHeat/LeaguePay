import { useEffect } from "react";

interface PageMeta {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogType?: string;
  ogUrl?: string;
}

export function usePageMeta(meta: PageMeta) {
  useEffect(() => {
    const previousTitle = document.title;
    const createdTags: HTMLMetaElement[] = [];

    if (meta.title) {
      document.title = meta.title;
    }

    function setMeta(property: string, content: string) {
      let tag = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
      if (!tag) {
        tag = document.querySelector(`meta[name="${property}"]`) as HTMLMetaElement | null;
      }
      if (tag) {
        tag.setAttribute("content", content);
      } else {
        tag = document.createElement("meta");
        tag.setAttribute("property", property);
        tag.setAttribute("content", content);
        document.head.appendChild(tag);
        createdTags.push(tag);
      }
    }

    if (meta.description) {
      const descTag = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
      if (descTag) {
        descTag.setAttribute("content", meta.description);
      }
    }

    if (meta.ogTitle) setMeta("og:title", meta.ogTitle);
    if (meta.ogDescription) setMeta("og:description", meta.ogDescription);
    if (meta.ogType) setMeta("og:type", meta.ogType);
    if (meta.ogUrl) setMeta("og:url", meta.ogUrl);

    return () => {
      document.title = previousTitle;
      createdTags.forEach((tag) => tag.remove());
    };
  }, [meta.title, meta.description, meta.ogTitle, meta.ogDescription, meta.ogType, meta.ogUrl]);
}
