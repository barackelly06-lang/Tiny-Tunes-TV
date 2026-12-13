
const express = require("express");

const app = express();

app.use(express.json({ limit: "20kb" }));

const PORT = process.env.PORT || 3000;
const API_TOKEN = process.env.REPLICATE_API_TOKEN;

const MODEL_URL =
  "https://api.replicate.com/v1/models/minimax/hailuo-2.3/predictions";

const ALLOWED_ORIGIN =
  process.env.ALLOWED_ORIGIN ||
  "https://barackelly06-lang.github.io";

// CORS protection
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && origin !== ALLOWED_ORIGIN) {
    return res.status(403).json({
      error: "Origin not allowed"
    });
  }

  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// Basic rate limiting
const requests = new Map();

app.use((req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const entry = requests.get(ip);

  if (!entry || now - entry.start > 15 * 60 * 1000) {
    requests.set(ip, {
      start: now,
      count: 1
    });
  } else {
    entry.count++;

    if (entry.count > 10) {
      return res.status(429).json({
        error: "Too many requests. Try again later."
      });
    }
  }

  next();
});

// Health check
app.get("/", (req, res) => {
  res.json({
    name: "Tiny-Tunes-TV",
    status: "online",
    message: "AI Cartoon Studio backend is running!"
  });
});

// Generate cartoon video
app.post("/api/generations", async (req, res) => {
  try {
    if (!API_TOKEN) {
      return res.status(500).json({
        error: "AI API token is not configured."
      });
    }

    const {
      prompt,
      style,
      duration_seconds
    } = req.body;

    if (
      typeof prompt !== "string" ||
      prompt.trim().length < 5 ||
      prompt.length > 1200
    ) {
      return res.status(400).json({
        error: "Enter a valid cartoon description."
      });
    }

    const duration = Number(duration_seconds);

    if (![6, 10].includes(duration)) {
      return res.status(400).json({
        error: "Choose a 6-second or 10-second video."
      });
    }

    const styles = {
      "original-3d-cartoon":
        "Original colourful 3D cartoon animation for children",

      "3d-storybook":
        "Whimsical 3D storybook animation",

      "educational":
        "Friendly educational 3D animation for children",

      "fantasy":
        "Magical fantasy 3D cartoon animation"
    };

    const animationStyle =
      styles[style] || styles["original-3d-cartoon"];

    const response = await fetch(MODEL_URL, {
      method: "POST",

      headers: {
        "Authorization": `Bearer ${API_TOKEN}`,
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        input: {
          prompt: `${animationStyle}. ${prompt.trim()}`,
          duration: duration,
          resolution: "768p",
          prompt_optimizer: true
        }
      })
    });

    const result = await response.json();

    if (!response.ok) {
      console.error("Replicate error:", result);

      return res.status(502).json({
        error: "Video generation request failed."
      });
    }

    res.json({
      id: result.id,
      status: result.status
    });

  } catch (error) {
    console.error("Generation error:", error);

    res.status(500).json({
      error: "Unable to start video generation."
    });
  }
});

// Check generation progress
app.get("/api/generations/:id", async (req, res) => {
  try {
    if (!API_TOKEN) {
      return res.status(500).json({
        error: "AI API token is not configured."
      });
    }

    const id = req.params.id;

    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      return res.status(400).json({
        error: "Invalid generation ID."
      });
    }

    const response = await fetch(
      `https://api.replicate.com/v1/predictions/${id}`,
      {
        headers: {
          "Authorization": `Bearer ${API_TOKEN}`
        }
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: "Unable to retrieve video status."
      });
    }

    let videoUrl = null;

    if (result.status === "succeeded") {
      videoUrl = Array.isArray(result.output)
        ? result.output[0]
        : typeof result.output === "string"
          ? result.output
          : result.output?.url || null;
    }

    res.json({
      id: result.id,
      status: result.status,
      video_url: videoUrl,
      error: result.error || null
    });

  } catch (error) {
    console.error("Status error:", error);

    res.status(500).json({
      error: "Unable to check generation progress."
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Tiny-Tunes-TV running on port ${PORT}`);
});
