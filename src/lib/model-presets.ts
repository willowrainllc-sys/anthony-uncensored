export const MODEL_PRESETS=[
 {id:'deepseek-r1-distill-qwen-1.5b-abliterated',name:'DeepSeek R1 Distill Qwen 1.5B \u00b7 abliterated',provider:'local-llama.cpp',status:'download'},
 {id:'eriktonon/deepseek-v4.1-flash-1017:latest',name:'DeepSeek V4.1 Flash',provider:'ollama',status:'offline'},
 {id:'qwen2.5:0.5b',name:'Qwen2.5 0.5B',provider:'ollama',status:'offline'},
] as const;
export type ModelStatus='ready'|'download'|'offline';
