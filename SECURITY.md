# Security Policy

## Scope

This policy covers the QueueUp repository ([narendersinghh/QueueUp](https://github.com/narendersinghh/QueueUp)) and the container images published from it (`ghcr.io/narendersinghh/queueup`). Third-party dependencies and the configuration of your own server are outside of it.

## Supported versions

Only the latest version of `main` and the latest release get fixes.

## Reporting a vulnerability

Please don't post the details in a public issue. Use *Security → Report a vulnerability* on [the repository](https://github.com/narendersinghh/QueueUp/security). If that button is not there, open an issue that only says you have a security report, and the maintainer will contact you.

Include:

- what the problem is and what an attacker could do with it
- the steps to reproduce it, or a proof of concept
- the version or commit you tested

Please keep the report private until a fix is out.

## Not a vulnerability

- reports without a demonstrable impact, or theoretical ones without a working example
- a server configured in an unsafe way (an exposed database, no TLS, weak secrets)
- denial of service or brute force without a missing common defense
- anything that needs physical access or a user attacking their own account
