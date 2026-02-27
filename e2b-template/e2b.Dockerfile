FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

# Install essential system tools and Node.js
RUN apt-get update && apt-get install -y \
    git \
    curl \
    jq \
    build-essential \
    pkg-config \
    libssl-dev \
    protobuf-compiler \
    unzip \
    ca-certificates \
    gnupg \
    && mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" | tee /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Install Rust
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
ENV PATH="/root/.cargo/bin:${PATH}"

# Install asdf 0.16+ (Go binary) - required by dojoup
RUN curl -sSfL https://github.com/asdf-vm/asdf/releases/download/v0.16.7/asdf-v0.16.7-linux-amd64.tar.gz | tar xz -C /usr/local/bin
ENV ASDF_DATA_DIR="/root/.local/share/asdf"
ENV PATH="/root/.local/share/asdf/shims:/root/.local/bin:${PATH}"

# Install Cairo (scarb) via starkup
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.starkup.sh | sh -s -- -y

# Install Dojo toolchain (sozo, katana, torii) via dojoup
RUN curl -L https://install.dojoengine.org | bash

# Reshim to ensure all shims are created
RUN asdf reshim

# Install Claude Code globally
RUN npm install -g @anthropic-ai/claude-code

# Make all tools accessible to any user (E2B runs as 'user' by default)
RUN echo 'export PATH="/root/.cargo/bin:/root/.local/share/asdf/shims:/root/.local/bin:$PATH"' > /etc/profile.d/dojo-env.sh \
    && echo 'export ASDF_DATA_DIR="/root/.local/share/asdf"' >> /etc/profile.d/dojo-env.sh \
    && chmod +x /etc/profile.d/dojo-env.sh \
    && chmod -R o+rx /root/.cargo /root/.local

# Create workspace directory
WORKDIR /workspace

# Set environment variables for non-interactive mode
ENV CLAUDE_CODE_ENTRYPOINT=cli

# Verify tools are available
RUN sozo --version && katana --version && torii --version && scarb --version
