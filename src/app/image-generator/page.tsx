import type { Metadata } from "next";
import SeoPage, { seoMeta } from "@/components/seo-page";
import { SITE } from "@/lib/branding";
export const metadata: Metadata = seoMeta("/image-generator",["AI Image Generator","Anthony Uncensored AI image generator: create and refine images in chat, 5 free images a day, Pro unlimited for $15/month."],["Team Image Generator","FreeChat Uncensored image generator for team content: create and refine visuals in the group feed, 5 free images a day."]);
export default function ImageGeneratorPage(){
  const free=SITE.isFreechat;
  return <SeoPage title={free?"Team Image Generator":"AI Image Generator"} intro={free?"FreeChat Uncensored image generator for team content: create and refine visuals in the group feed, 5 free images a day.":"Anthony Uncensored AI image generator: create and refine images in chat, 5 free images a day, Pro unlimited for $15/month."} sections={[{h:"Create in conversation",p:"Describe the image, then refine style, subject or composition with follow-up messages instead of re-typing a perfect prompt."},
{h:"For content and business",p:"Social posts, product mockups, flyers, thumbnails and concept art — download the result and use it in your workflow."},
{h:"Start free",p:"5 free images and 10 free chats per day, no trial and no card required. Pro is $15/month unlimited."}]} />;
}
