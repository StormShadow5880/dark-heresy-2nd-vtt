FROM python:3.12-alpine
WORKDIR /app
COPY server.py .
COPY static ./static
ENV DATA_DIR=/data PORT=8080
VOLUME /data
EXPOSE 8080
CMD ["python", "-u", "server.py"]
