# Use an official Python runtime as a parent image
FROM python:3.11-slim

# Set the working directory in the container
WORKDIR /app

# Copy the requirements file into the container
COPY requirements.txt .

# Install dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the application code into the container
COPY . .

# Expose port 5000 for the Flask application
EXPOSE 5000

# Set environment variables
ENV FLASK_ENV=production
ENV PYTHONUNBUFFERED=1

# Define Docker HEALTHCHECK instruction
# We use Python's built-in urllib to query the readiness check.
# This eliminates the dependency on curl/wget and keeps the container secure and lean.
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request, sys; \
                 try: urllib.request.urlopen('http://localhost:5000/health/readiness', timeout=2); sys.exit(0) \
                 except Exception: sys.exit(1)"

# Command to run the application
CMD ["python", "app.py"]
