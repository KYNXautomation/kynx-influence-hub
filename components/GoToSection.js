"use client";

import { useEffect } from "react";
import Link from "next/link";
import { basePath } from "../lib/paths";

// These pages are now parts of the home page (or of `page`); their old addresses lead to the right part.
export function GoToSection({ page = "/", id }) {
  useEffect(() => { window.location.replace(`${basePath}${page}#${id}`); }, [page, id]);
  return <p className="empty"><Link href={`${page}#${id}`}>Continue to KYNX Influence Hub</Link></p>;
}
