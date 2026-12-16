FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY . .
# 구글 로그인 버튼에 쓰는 공개 값. 빌드 때 --build-arg GOOGLE_CLIENT_ID=... 로 넣는다.
ARG GOOGLE_CLIENT_ID
ENV GOOGLE_CLIENT_ID=$GOOGLE_CLIENT_ID
RUN npm run build -w web

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app .
WORKDIR /app/server
USER node
EXPOSE 3000
CMD ["npx", "tsx", "src/index.ts"]
