const quakeflow = {
  "6": {
    "class_type": "LlamaCppTaskProfile",
    "inputs": {
      "profile_snapshot": "{\"description\":\"No prompt transformation.\",\"id\":\"freeform\",\"name\":\"Freeform\",\"prompt_prefix\":\"\",\"prompt_suffix\":\"\",\"schema_version\":1,\"system_prompt\":\"\"}"
    },
  },
  "7": {
    "class_type": "LlamaCppGenerate",
    "inputs": {
      "prompt": "",
      "server_url": [
        "9",
        0
      ],
      "model": "Llama-3.2-3B.Q8_0.gguf",
      "system_prompt": "",
      "thinking_mode": "auto",
      "max_tokens": 257,
      "sampling_mode": "custom",
      "temperature": 0.90,
      "top_p": 0.9,
      "top_k": 40,
      "min_p": 0.05,
      "repeat_penalty": 1.15,
      "presence_penalty": 0.2,
      "frequency_penalty": 0.0,
      "seed": 0,
      "cache_prompt": false,
      "stop_sequences": "Page: /",
      "api_key_env": "LLAMACPP_API_KEY",
      "verify_tls": true,
      "request_timeout": 300,
      "image_amount": 0,
      "include_image_batch": false,
      "release_after_generation": true,
      "partial_output_policy": "raise_error",
      "budget_policy": "off",
      "profile": [
        "6",
        0
      ]
    },
  },
  "8": {
    "class_type": "LlamaCppPromptOutput",
    "inputs": {
      "plaintext": false,
      "text": [
        "7",
        0
      ]
    },
  },
  "9": {
    "class_type": "StartLlamaCppServer",
    "inputs": {
      "model": "Llama-3.2-3B.Q8_0.gguf",
      "context_size": 4096,
      "gpu_layers": "",
      "main_gpu": 0,
      "port": 8080,
      "threads": "",
      "batch_size": 512,
      "flash_attention": false,
      "timeout": "60",
      "binary_path": "/art/llama.cpp/build/bin/llama-server",
      "host": "127.0.0.1",
      "tensor_split": "",
      "no_mmap": false,
      "flash_attention_mode": "auto",
      "mmproj": "(none - text only)",
      "sleep_idle_seconds": 0,
      "api_key_file": "",
      "api_key_env": "LLAMACPP_API_KEY",
      "media_path": "",
      "fit_mode": "upstream default",
      "unload_comfy_models_before_start": true,
      "extra_args": "--jinja --chat-template-file /art/ComfyUI/models/LLM/gguf/raw.jinja"
    },
  }
};

export interface QuakeFlowOptions {
  model: string;
  thinking_mode: string;
  max_tokens: number;
  temperature: number;
  top_p: number;
  top_k: number;
  min_p: number;
  repeat_penalty: number;
  presence_penalty: number;
  frequency_penalty: number;
}

export function createQuakeFlow(options: Partial<QuakeFlowOptions>): typeof quakeflow {
  const flow = quakeflow;
  if (typeof options.model === "string")
    flow["7"].inputs.model = options.model;
  if (typeof options.thinking_mode === "string")
    flow["7"].inputs.thinking_mode = options.thinking_mode;
  if (typeof options.max_tokens === "number")
    flow["7"].inputs.max_tokens = options.max_tokens;
  if (typeof options.temperature === "number")
    flow["7"].inputs.temperature = options.temperature;
  if (typeof options.top_p === "number")
    flow["7"].inputs.top_p = options.top_p;
  if (typeof options.top_k === "number")
    flow["7"].inputs.top_k = options.top_k;
  if (typeof options.min_p === "number")
    flow["7"].inputs.min_p = options.min_p;
  if (typeof options.repeat_penalty === "number")
    flow["7"].inputs.repeat_penalty = options.repeat_penalty;
  if (typeof options.presence_penalty === "number")
    flow["7"].inputs.presence_penalty = options.presence_penalty;
  if (typeof options.frequency_penalty === "number")
    flow["7"].inputs.frequency_penalty = options.frequency_penalty;
  if (typeof options.model === "string")
    flow["9"].inputs.model = options.model;
  return flow;
}

export const quake_llama32 = createQuakeFlow({
  model: "Llama-3.2-3B.Q8_0.gguf",
  thinking_mode: "auto",
  max_tokens: 257,
  temperature: 0.90,
  top_p: 0.9,
  top_k: 40,
  min_p: 0.0,
  repeat_penalty: 1.15,
  presence_penalty: 0.2,
  frequency_penalty: 0.0,
});

export const quake_gemma4 = createQuakeFlow({
  model: "waluigi_gemma4_e4b.Q4_K_M.gguf",
  thinking_mode: "off",
  max_tokens: 385,
  temperature: 1.0,
  top_p: 0.95,
  top_k: 64,
  min_p: 0.0,
  repeat_penalty: 1.05,
  presence_penalty: 0.0,
  frequency_penalty: 0.0,
});
