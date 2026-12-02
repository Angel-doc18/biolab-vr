# The Studio's tools: Chromium (Playwright 1.65.1), Node, ffmpeg, Piper and
# two voices. The code itself is the repository mounted at /repo (read-only),
# so an update is a git pull and a restart.
FROM mcr.microsoft.com/playwright:v1.65.1-noble
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl ca-certificates util-linux && rm -rf /var/lib/apt/lists/*
# Piper 2023.11.14-2 (MIT). Voices: en_GB cori high (public domain recordings),
# fr_FR siwis medium (CC BY 4.0, credited in the notes of every French video).
RUN curl -fsSL https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz | tar xz -C /opt \
 && mkdir -p /opt/voices && cd /opt/voices \
 && for v in en/en_GB/cori/high/en_GB-cori-high fr/fr_FR/siwis/medium/fr_FR-siwis-medium; do \
      n=$(basename $v); \
      curl -fsSL -o $n.onnx https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/$v.onnx; \
      curl -fsSL -o $n.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/$v.onnx.json; \
    done
ENV STUDIO_PIPER=/opt/piper/piper STUDIO_VOICES=/opt/voices STUDIO_CACHE=/work/cache STUDIO_THREADS=2 NODE_NO_WARNINGS=1
WORKDIR /repo/studio
