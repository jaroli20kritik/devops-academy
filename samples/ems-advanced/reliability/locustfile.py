"""EMS load test (Locust). Headless: locust -f locustfile.py --headless -u 20 -r 10 -t 30s --host http://127.0.0.1:8080"""
import random

from locust import HttpUser, between, task


class EmsUser(HttpUser):
    wait_time = between(0.05, 0.2)

    @task(3)
    def list_employees(self):
        self.client.get("/api/employees", name="/api/employees")

    @task(1)
    def get_employee(self):
        self.client.get(f"/api/employees/{random.randint(1, 50)}", name="/api/employees/{id}")
