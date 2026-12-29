FROM node:24-alpine
ENV NODE_ENV=production RADAR_DATA=/data PORT=8090
WORKDIR /app
COPY package.json ./
COPY apps ./apps
COPY packages ./packages
COPY db ./db
COPY ops ./ops
COPY fixtures ./fixtures
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8090)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/web/server.mjs"]
