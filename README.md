# D11. Container Health Checks & Monitoring Demo

This project demonstrates the principles of **Container Health Checks & Monitoring** to build reliable, self-healing, and observable systems. It includes a Python Flask API with health check probes, simulated failure endpoints, and a beautiful dashboard UI.

---

## 1. What are Container Health Checks and Why do we need them?

In cloud-native applications running in Docker or Kubernetes, a **Health Check** is a automated test run at regular intervals to check if the application is running correctly.

Without health checks:
* If a container encounters a deadlock or database outage, it will keep running silently, serving errors to users.
* If a new version of the app is deployed, the system might start sending user requests before the app has finished loading, leading to connection failures.

Health checks allow orchestrators to **self-heal** (restart hanging containers) and manage **routing** (stop sending traffic to containers that are not ready).

---

## 2. Liveness, Readiness, and Startup Probes

Modern container systems utilize three specialized checks:

| Probe Type | What it checks | Action on Failure | Example Scenario |
|---|---|---|---|
| **Startup Probe** | Has the application finished loading/starting? | Other probes are paused. If it fails too many times, the container is restarted. | Migrating a database or loading a large ML model on boot. |
| **Liveness Probe** | Is the application still running, or is it deadlocked/frozen? | Container is restarted immediately. | Code encounters an infinite loop or thread deadlock. |
| **Readiness Probe** | Is the application ready to accept user requests? | Container is kept running, but removed from load-balancer routing. | Database goes down. We want to stop user traffic, but NOT restart (which doesn't fix a DB issue). |

---

## 3. Docker HEALTHCHECK Configuration

Docker uses the `HEALTHCHECK` instruction in a `Dockerfile` to determine the health of a container. It executes a command inside the container and uses the exit status:
* **`0`**: Healthy
* **`1`**: Unhealthy

In our `Dockerfile`, we configure it as:
```dockerfile
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request, sys; \
                 try: urllib.request.urlopen('http://localhost:5000/health/readiness', timeout=2); sys.exit(0) \
                 except Exception: sys.exit(1)"
```

### Explanation of parameters:
1. `--interval=5s`: Run the health check command every 5 seconds.
2. `--timeout=3s`: If the check takes longer than 3 seconds to respond, count it as a failure.
3. `--start-period=5s`: The initialization period. If the check fails during the first 5 seconds, it is ignored (helps prevent boot loops during slow start).
4. `--retries=3`: The container must fail the health check 3 consecutive times to be marked `unhealthy`.

---

## 4. How to Run and Verify

### Prerequisites
* Python 3.10+ (to run locally)
* Docker (to run as container)

### Method A: Running Locally (For Fast Iteration)
1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Start the application:
   ```bash
   python app.py
   ```
3. Open `http://127.0.0.1:5000` in your web browser.
4. Interact with the dashboard to simulate database disconnection or deadlock.

### Method B: Running in Docker (To Verify Container Health Checks)
1. Build the Docker image:
   ```bash
   docker build -t container-health-demo .
   ```
2. Run the container:
   ```bash
   docker run -d -p 5000:5000 --name health-demo container-health-demo
   ```
3. Monitor the container status using Docker:
   ```bash
   docker ps
   ```
   * *First 5-10 seconds*: Status will show `(health: starting)`
   * *After 10 seconds*: Status transitions to `(healthy)`
4. Open `http://localhost:5000` and click **"Disconnect DB"**.
5. Run `docker ps` again and watch the container status change to `(unhealthy)`.
6. Inspect the detailed health check logs:
   ```bash
   docker inspect --format='{{json .State.Health}}' health-demo
   ```
7. Click **"Recover All Systems"** on the dashboard and observe the container return to `(healthy)`.
8. Clean up:
   ```bash
   docker stop health-demo && docker rm health-demo
   ```
