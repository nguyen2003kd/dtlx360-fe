FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE_URL=/api
ARG VITE_AUTH_LOGIN_PATH=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_AUTH_LOGIN_PATH=$VITE_AUTH_LOGIN_PATH
RUN npm run build
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
