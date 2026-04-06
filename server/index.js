import express from "express";
import cors from "cors";
import multer from "multer";
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";
import ffprobePath from "ffprobe-static";
import { mkdir, unlink } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(
  typeof ffprobePath === "string" ? ffprobePath : ffprobePath.path
);

const UPLOAD_DIR = path.join(__dirname, "uploads");
const OUTPUT_DIR = path.join(__dirname, "output");
const PORT = process.env.PORT || 3000;

await mkdir(UPLOAD_DIR, { recursive: true });
await mkdir(OUTPUT_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 500 },
});

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());
app.use("/files", express.static(OUTPUT_DIR, { maxAge: "1d" }));

function probeDurationSeconds(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const d = metadata?.format?.duration;
      if (typeof d !== "number" || !Number.isFinite(d) || d <= 0) {
        return reject(new Error("Could not read video duration"));
      }
      resolve(d);
    });
  });
}

function extensionForFormat(format) {
  const f = String(format || "mp4").toLowerCase();
  if (f === "webm") return "webm";
  if (f === "mkv") return "mkv";
  if (f === "mov") return "mov";
  if (f === "avi") return "avi";
  if (f === "flv") return "flv";
  if (f === "3gp") return "3gp";
  if (f === "ogv") return "ogv";
  return "mp4";
}

function audioKbpsForFormat(format) {
  if (format === "webm") return 96;
  if (format === "3gp") return 64;
  return 128;
}

function buildFfmpegCommand(inputPath, outputPath, opts) {
  const { format, mode, crf, bitrateKbps } = opts;
  const ext = extensionForFormat(format);

  return new Promise((resolve, reject) => {
    let cmd = ffmpeg(inputPath);
    if (ext === "mp4") {
      cmd = cmd.outputOptions("-movflags", "+faststart");
    }

    if (ext === "webm") {
      cmd = cmd
        .videoCodec("libvpx-vp9")
        .audioCodec("libopus")
        .outputOptions("-b:a", "96k");
      if (mode === "crf") {
        const c = Math.min(63, Math.max(4, Number(crf) || 32));
        cmd = cmd.outputOptions("-crf", String(c)).outputOptions("-b:v", "0");
      } else {
        const kbps = Math.max(100, Math.min(50000, Number(bitrateKbps) || 1500));
        cmd = cmd
          .outputOptions("-b:v", `${kbps}k`)
          .outputOptions("-maxrate", `${Math.round(kbps * 1.2)}k`)
          .outputOptions("-bufsize", `${Math.round(kbps * 2)}k`);
      }
    } else if (ext === "ogv") {
      cmd = cmd
        .videoCodec("libtheora")
        .audioCodec("libvorbis")
        .outputOptions("-b:a", "96k");
      if (mode === "crf") {
        const c = Math.min(10, Math.max(4, Math.round((Number(crf) || 28) / 5)));
        cmd = cmd.outputOptions("-q:v", String(c));
      } else {
        const kbps = Math.max(200, Math.min(50000, Number(bitrateKbps) || 2000));
        cmd = cmd.outputOptions("-b:v", `${kbps}k`);
      }
    } else {
      let containerAudio = "aac";
      if (ext === "avi") containerAudio = "mp3";
      if (ext === "flv") containerAudio = "aac";
      if (ext === "3gp") {
        cmd = cmd.outputOptions("-vf", "scale='min(640,iw)':-2");
      }
      cmd = cmd
        .videoCodec("libx264")
        .audioCodec(containerAudio)
        .outputOptions("-b:a", `${audioKbpsForFormat(ext)}k`);
      if (mode === "crf") {
        const c = Math.min(51, Math.max(18, Number(crf) || 28));
        cmd = cmd.outputOptions("-crf", String(c)).outputOptions("-preset", "medium");
      } else {
        const kbps = Math.max(200, Math.min(50000, Number(bitrateKbps) || 2500));
        cmd = cmd
          .outputOptions("-b:v", `${kbps}k`)
          .outputOptions("-maxrate", `${Math.round(kbps * 1.2)}k`)
          .outputOptions("-bufsize", `${Math.round(kbps * 2)}k`);
      }
    }

    cmd
      .on("error", (err, _stdout, stderr) => {
        console.error(stderr);
        reject(err);
      })
      .on("end", () => resolve())
      .save(outputPath);
  });
}

async function transcode(inputPath, outputPath, body) {
  const format = extensionForFormat(body.outputFormat);
  const mode = body.mode === "bitrate" ? "bitrate" : body.mode === "targetMb" ? "targetMb" : "crf";
  let crf = Number(body.crf);
  let bitrateKbps = body.bitrateKbps != null ? Number(body.bitrateKbps) : null;
  const targetMb = body.targetMb != null ? Number(body.targetMb) : null;

  if (mode === "targetMb") {
    if (!targetMb || targetMb <= 0) throw new Error("targetMb must be a positive number");
    const duration = await probeDurationSeconds(inputPath);
    const targetBits = targetMb * 8 * 1024 * 1024;
    const audioKbps = audioKbpsForFormat(format);
    const videoKbps = Math.floor(targetBits / duration / 1000 - audioKbps);
    bitrateKbps = Math.max(200, Math.min(50000, videoKbps));
  }

  const opts = { format, mode: mode === "targetMb" ? "bitrate" : mode, crf, bitrateKbps };
  await buildFfmpegCommand(inputPath, outputPath, opts);
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, ffmpeg: Boolean(ffmpegPath && existsSync(ffmpegPath)) });
});

app.post("/api/convert", upload.single("video"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Missing file field `video`" });
  }

  const inputPath = req.file.path;
  const id = uuidv4();
  const ext = extensionForFormat(req.body.outputFormat);
  const outName = `${id}.${ext}`;
  const outputPath = path.join(OUTPUT_DIR, outName);

  try {
    await transcode(inputPath, outputPath, req.body);
    res.download(outputPath, `converted.${ext}`, async (err) => {
      await unlink(inputPath).catch(() => {});
      await unlink(outputPath).catch(() => {});
      if (err && !res.headersSent) {
        console.error(err);
      }
    });
  } catch (e) {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
    console.error(e);
    res.status(500).json({ error: e.message || "Conversion failed" });
  }
});

app.post("/api/convert-share", upload.single("video"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Missing file field `video`" });
  }

  const inputPath = req.file.path;
  const id = uuidv4();
  const ext = extensionForFormat(req.body.outputFormat);
  const outName = `${id}.${ext}`;
  const outputPath = path.join(OUTPUT_DIR, outName);

  try {
    await transcode(inputPath, outputPath, req.body);
    await unlink(inputPath).catch(() => {});
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({
      ok: true,
      shareUrl: `${baseUrl}/files/${outName}`,
      fileName: outName,
    });
  } catch (e) {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
    console.error(e);
    res.status(500).json({ error: e.message || "Conversion failed" });
  }
});

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});
