const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Video = require('../models/Video');

// Procesar video a HLS con cifrado AES-128
exports.processVideoToHLS = async (inputPath, videoId, encryptionKey) => {
  return new Promise((resolve, reject) => {
    try {
      // Crear carpetas necesarias
      const hlsDir = path.join(process.env.HLS_PATH || './hls', videoId.toString());
      if (!fs.existsSync(hlsDir)) {
        fs.mkdirSync(hlsDir, { recursive: true });
      }

      const segmentsDir = path.join(hlsDir, 'segments');
      if (!fs.existsSync(segmentsDir)) {
        fs.mkdirSync(segmentsDir, { recursive: true });
      }

      // Crear archivo de clave
      const keyPath = path.join(hlsDir, 'key.bin');
      const keyBuffer = Buffer.from(encryptionKey, 'hex');
      fs.writeFileSync(keyPath, keyBuffer);

      // Crear archivo de info de clave (para FFmpeg)
      const keyInfoPath = path.join(hlsDir, 'key.info');
      const keyInfoContent = `${keyPath}\n${keyPath}\n${crypto.randomBytes(16).toString('hex')}`;
      fs.writeFileSync(keyInfoPath, keyInfoContent);

      // Ruta del archivo de salida HLS
      const outputPath = path.join(hlsDir, 'playlist.m3u8');

      // Configurar FFmpeg
      ffmpeg(inputPath)
        .outputOptions([
          '-c:v libx264',
          '-c:a aac',
          '-hls_time 10',
          '-hls_list_size 0',
          '-hls_key_info_file', keyInfoPath,
          '-hls_encryption', 'aes128',
          '-hls_playlist_type vod',
          '-hls_segment_filename', path.join(segmentsDir, 'segment_%03d.ts'),
          '-movflags +faststart',
          '-profile:v baseline',
          '-level 3.0',
          '-start_number 0'
        ])
        .output(outputPath)
        .on('start', (commandLine) => {
          console.log('Procesando video con FFmpeg:', commandLine);
        })
        .on('progress', (progress) => {
          console.log(`Procesando: ${progress.percent || 0}%`);
        })
        .on('end', async () => {
          try {
            // Actualizar video en DB
            const video = await Video.findById(videoId);
            if (video) {
              // Obtener duración
              const probe = await new Promise((resolve, reject) => {
                ffmpeg.ffprobe(inputPath, (err, metadata) => {
                  if (err) reject(err);
                  else resolve(metadata);
                });
              });

              video.hlsPath = outputPath;
              video.segmentsPath = segmentsDir;
              video.duration = probe.format.duration || 0;
              video.isProcessed = true;
              await video.save();

              console.log(`✅ Video ${videoId} procesado exitosamente`);
              resolve({ videoId, hlsPath: outputPath });
            }
          } catch (error) {
            console.error('Error actualizando video:', error);
            reject(error);
          }
        })
        .on('error', (err) => {
          console.error('Error en FFmpeg:', err);
          reject(err);
        })
        .run();
    } catch (error) {
      reject(error);
    }
  });
};

// Generar thumbnail
exports.generateThumbnail = async (inputPath, outputPath, time = '00:00:01') => {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .screenshots({
        timestamps: [time],
        filename: 'thumbnail.jpg',
        folder: outputPath,
        size: '320x180'
      })
      .on('end', () => {
        resolve(path.join(outputPath, 'thumbnail.jpg'));
      })
      .on('error', (err) => {
        reject(err);
      });
  });
};