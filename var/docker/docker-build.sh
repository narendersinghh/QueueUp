#!/bin/bash

set -o xtrace

docker rmi localhost/queueup || true
docker build --target dist -t localhost/queueup -f Dockerfile.dev .
docker build --target devcontainer -t localhost/queueup-devcontainer -f Dockerfile.dev .
