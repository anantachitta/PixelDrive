# Stage 1: Build PixelDrive frontend assets and package assets.zip
FROM --platform=$BUILDPLATFORM node:22-alpine AS frontend-builder
ARG VERSION=4.53.0

WORKDIR /src/assets
ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN apk add --no-cache zip
COPY assets/package.json assets/package-lock.json ./
RUN npm install --legacy-peer-deps
COPY assets/ ./
RUN node -e "const fs=require('fs'); const p=JSON.parse(fs.readFileSync('package.json','utf8')); p.version='${VERSION}'; fs.writeFileSync('package.json', JSON.stringify(p, null, 2)+'\n');" \
    && npm run build
WORKDIR /src
RUN zip -r /src/assets.zip assets/build

# Stage 2: Build PixelDrive Go backend with embedded assets.zip
FROM --platform=$BUILDPLATFORM golang:1.26-alpine AS backend-builder
ARG TARGETOS=linux
ARG TARGETARCH=amd64
ARG VERSION=4.53.0
ARG COMMIT=000000

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=frontend-builder /src/assets.zip ./application/statics/assets.zip
RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -trimpath \
    -ldflags "-s -w -X 'github.com/cloudreve/Cloudreve/v4/application/constants.BackendVersion=${VERSION}' -X 'github.com/cloudreve/Cloudreve/v4/application/constants.LastCommit=${COMMIT}'" \
    -o /out/pixeldrive .

# Stage 3: Runtime image
FROM alpine:3.23

WORKDIR /pixeldrive

RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates tzdata vips-tools ffmpeg libreoffice aria2 supervisor font-noto font-noto-cjk libheif libraw-tools \
    && cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime \
    && echo "Asia/Shanghai" > /etc/timezone \
    && mkdir -p ./data/temp/aria2 \
    && chmod -R 766 ./data/temp/aria2

ENV CR_ENABLE_ARIA2=1 \
    CR_SETTING_DEFAULT_thumb_ffmpeg_enabled=1 \
    CR_SETTING_DEFAULT_thumb_vips_enabled=1 \
    CR_SETTING_DEFAULT_thumb_libreoffice_enabled=1 \
    CR_SETTING_DEFAULT_media_meta_ffprobe=1 \
    CR_SETTING_DEFAULT_thumb_libraw_enabled=1

COPY .build/aria2.supervisor.conf .build/entrypoint.sh ./
COPY --from=backend-builder /out/pixeldrive ./pixeldrive

RUN sed -i 's/\r$//' ./entrypoint.sh ./aria2.supervisor.conf && chmod +x ./pixeldrive ./entrypoint.sh

EXPOSE 5212 443 6888 6888/udp

VOLUME ["/pixeldrive/data"]

ENTRYPOINT ["sh", "./entrypoint.sh"]
