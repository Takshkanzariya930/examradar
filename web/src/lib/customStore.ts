"use client";

import type { CustomSubject } from "./types";

const KEY = "examradar:subjects";

export function loadCustom(): CustomSubject[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function getCustom(id: string): CustomSubject | undefined {
  return loadCustom().find((s) => s.id === id);
}

export function saveCustom(s: CustomSubject) {
  const rest = loadCustom().filter((x) => x.id !== s.id);
  localStorage.setItem(KEY, JSON.stringify([s, ...rest]));
}

export function deleteCustom(id: string) {
  localStorage.setItem(KEY, JSON.stringify(loadCustom().filter((x) => x.id !== id)));
}

export const newCustomId = () => `custom-${Math.random().toString(36).slice(2, 8)}`;
