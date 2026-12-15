"use client";

import { useEffect } from "react";
import Link from "next/link";
import { basePath } from "../lib/paths";

// These pages are now parts of the home page; their old addresses lead to the right part.
export function GoToSection({ id }) {
  useEffect(() => { window.location.replace(`${basePath}/#${id}`); }, [id]);
  return <p className="empty"><Link href={`/#${id}`}>Continue to KYNX Influence Hub</Link></p>;
}
