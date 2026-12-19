export const quakeflow = {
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
      "max_tokens": 385,
      "sampling_mode": "custom",
      "temperature": 0.85,
      "top_p": 0.9,
      "top_k": 40,
      "min_p": 0.05,
      "repeat_penalty": 1.15,
      "presence_penalty": 0.4,
      "frequency_penalty": 0.2,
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
