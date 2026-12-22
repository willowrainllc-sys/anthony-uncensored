/**
 * AI provider catalogue (Ideavo-style "Connect provider" list).
 * Pure data shared by the hamburger panel and the server routes.
 * Every entry speaks the OpenAI-compatible /chat/completions + /models
 * shape, so one routing/test path drives all of them. The model id is
 * user-editable in the panel — defaults are starting points, and the
 * live Test call is what proves a key + model actually work.
 */
export interface AiProvider {
  id: string;
  label: string;
  /** OpenAI-compatible base URL, no trailing /chat/completions. */
  baseUrl: string;
  defaultModel: string;
  keyUrl: string;
  note?: string;
}

export const AI_PROVIDERS: readonly AiProvider[] = [
  { id: "alibaba-coding", label: "Alibaba Coding", baseUrl: "https://coding-intl.dashscope.aliyuncs.com/v1", defaultModel: "qwen3-coder-plus", keyUrl: "https://bailian.console.alibabacloud.com" },
  { id: "amazon-bedrock", label: "Amazon Bedrock", baseUrl: "https://bedrock-mantle.us-east-1.api.aws/v1", defaultModel: "openai.gpt-oss-120b", keyUrl: "https://console.aws.amazon.com/bedrock", note: "Needs a Bedrock API key (bearer). Region is in the base URL — edit the model/region if yours differs." },
  { id: "anthropic", label: "Anthropic", baseUrl: "https://api.anthropic.com/v1", defaultModel: "claude-sonnet-4-5", keyUrl: "https://console.anthropic.com/settings/keys" },
  { id: "chutes", label: "Chutes", baseUrl: "https://llm.chutes.ai/v1", defaultModel: "deepseek-ai/DeepSeek-V3-0324", keyUrl: "https://chutes.ai/app/api" },
  { id: "google", label: "Google", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", defaultModel: "gemini-2.5-flash", keyUrl: "https://aistudio.google.com/apikey" },
  { id: "kimi-coding", label: "Kimi for Coding", baseUrl: "https://api.kimi.com/coding/v1", defaultModel: "kimi-for-coding", keyUrl: "https://www.kimi.com/code/console" },
  { id: "meta", label: "Meta", baseUrl: "https://api.llama.com/compat/v1", defaultModel: "Llama-4-Maverick-17B-128E-Instruct-FP8", keyUrl: "https://llama.developer.meta.com" },
  { id: "minimax-coding", label: "MiniMax Coding", baseUrl: "https://api.minimax.io/v1", defaultModel: "MiniMax-M2", keyUrl: "https://platform.minimax.io" },
  { id: "mistral", label: "Mistral", baseUrl: "https://api.mistral.ai/v1", defaultModel: "mistral-large-latest", keyUrl: "https://console.mistral.ai/api-keys" },
  { id: "nvidia", label: "NVIDIA", baseUrl: "https://integrate.api.nvidia.com/v1", defaultModel: "meta/llama-3.3-70b-instruct", keyUrl: "https://build.nvidia.com" },
  { id: "ollama-cloud", label: "Ollama Cloud", baseUrl: "https://ollama.com/v1", defaultModel: "gpt-oss:120b", keyUrl: "https://ollama.com/settings/keys" },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", defaultModel: "gpt-4o-mini", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "opencode", label: "OpenCode", baseUrl: "https://opencode.ai/zen/v1", defaultModel: "claude-sonnet-4-5", keyUrl: "https://opencode.ai/auth" },
  { id: "opencode-go", label: "OpenCode Go", baseUrl: "https://opencode.ai/zen/go/v1", defaultModel: "glm-4.6", keyUrl: "https://opencode.ai/auth" },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", defaultModel: "openrouter/auto", keyUrl: "https://openrouter.ai/settings/keys" },
  { id: "together", label: "Together AI", baseUrl: "https://api.together.xyz/v1", defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo", keyUrl: "https://api.together.ai/settings/api-keys" },
  { id: "tokenrouter", label: "TokenRouter", baseUrl: "https://api.tokenrouter.com/v1", defaultModel: "gpt-4o-mini", keyUrl: "https://tokenrouter.com", note: "Confirm the base URL/model from your TokenRouter dashboard — Test proves it." },
  { id: "xai", label: "xAI", baseUrl: "https://api.x.ai/v1", defaultModel: "grok-3-mini", keyUrl: "https://console.x.ai" },
  { id: "zai-coding", label: "Zai Coding", baseUrl: "https://api.z.ai/api/coding/paas/v4", defaultModel: "glm-4.6", keyUrl: "https://z.ai/manage-apikey/apikey-list" },
] as const;

export function findAiProvider(id: string): AiProvider | null {
  return AI_PROVIDERS.find((p) => p.id === id) ?? null;
}

/** Vault id for a provider key (custom providers use provider:custom-<slug>). */
export const providerVaultId = (id: string) => `provider:${id}`;
export const PROVIDER_COOKIE = "au-ai-provider";
