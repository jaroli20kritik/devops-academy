#!/usr/bin/env python3
"""OpenTelemetry tracing demo (Python SDK, console exporter) — EMS salary run ka ek request trace.

Ye EMS ka .NET code nahi; concept dikhane ke liye: ek trace, parent/child spans, attributes,
error status, aur log line mein trace_id (logs ↔ traces correlation).
"""
import logging
import time

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import ConsoleSpanExporter, SimpleSpanProcessor
from opentelemetry.trace import Status, StatusCode

provider = TracerProvider(resource=Resource.create({"service.name": "ems-api"}))
provider.add_span_processor(SimpleSpanProcessor(ConsoleSpanExporter(formatter=lambda s: (
    f"span name={s.name!r} trace_id={s.context.trace_id:032x} span_id={s.context.span_id:016x} "
    f"parent={'%016x' % s.parent.span_id if s.parent else None} "
    f"duration_ms={(s.end_time - s.start_time) / 1e6:.0f} status={s.status.status_code.name}\n"))))
trace.set_tracer_provider(provider)
tracer = trace.get_tracer("ems.salary")
logging.basicConfig(format="%(levelname)s trace_id=%(trace_id)s %(message)s", level=logging.INFO)
log = logging.getLogger("ems")


def current_trace_id() -> str:
    return f"{trace.get_current_span().get_span_context().trace_id:032x}"


with tracer.start_as_current_span("POST /api/salary/run") as root:
    root.set_attribute("http.route", "/api/salary/run")
    with tracer.start_as_current_span("SELECT employees (Azure SQL)") as db:
        db.set_attribute("db.system", "mssql")
        time.sleep(0.12)
    with tracer.start_as_current_span("POST payroll-service /calculate") as call:
        time.sleep(0.30)
        call.set_status(Status(StatusCode.ERROR, "timeout"))
        log.error("Salary calculation failed for dept 42: payroll timeout", extra={"trace_id": current_trace_id()})
    root.set_attribute("http.response.status_code", 500)
    root.set_status(Status(StatusCode.ERROR))
