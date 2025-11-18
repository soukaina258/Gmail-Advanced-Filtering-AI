# Dockerfile
FROM python:3.12-slim

WORKDIR /app

# Install system dependencies: openblas for performance, build-essential + cmake for compiling llama-cpp-python from source, libgomp1 for OpenMP
RUN apt-get update && apt-get install -y --no-install-recommends \
    libopenblas0 \
    libgomp1 \
    libopenblas-dev \
    build-essential \
    cmake \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements
COPY requirements.txt .

# Install Python dependencies (excluding llama-cpp-python)
RUN pip install --no-cache-dir -r requirements.txt

# Set CMake args for OpenBLAS acceleration and OpenMP during source build
ENV CMAKE_ARGS="-DLLAMA_BLAS=ON -DLLAMA_BLAS_VENDOR=OpenBLAS -DLLAMA_OPENMP=ON"

# Install llama-cpp-python from source (forces build with BLAS and OpenMP)
RUN pip install --no-cache-dir --upgrade --no-binary=llama-cpp-python llama-cpp-python

# Clean up build dependencies to reduce image size (keep runtime libs: libopenblas0 and libgomp1)
RUN apt-get purge -y --auto-remove libopenblas-dev build-essential cmake \
    && rm -rf /var/lib/apt/lists/* \
    && pip cache purge

# Copy the application code
COPY app.py .

# Expose the port
EXPOSE 8080

# Run the FastAPI server with uvicorn
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080"]