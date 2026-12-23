import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const now = new Date("2026-12-23T00:00:00.000Z");
  const pages: Array<[string, number, "weekly"|"monthly"|"yearly"]> = [
    ["/",1,"weekly"],["/features",0.9,"weekly"],["/pricing",0.9,"weekly"],
    ["/ai-chat",0.8,"monthly"],["/image-generator",0.8,"monthly"],
    ["/team-workstation",0.8,"monthly"],["/help",0.7,"monthly"],
    ["/about",0.6,"monthly"],["/tutorial",0.6,"monthly"],["/contact",0.4,"monthly"],
    ["/privacy",0.3,"yearly"],["/terms",0.3,"yearly"],
  ];
  return pages.map(([path,priority,changeFrequency])=>({url:`${base}${path}`,lastModified:now,changeFrequency,priority}));
}
