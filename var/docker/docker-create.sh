#!/usr/bin/env bash

docker kill queueup || true 
docker rm queueup || true 
docker create --name queueup -p 3000:3000 -p 4200:4200 localhost/queueup
