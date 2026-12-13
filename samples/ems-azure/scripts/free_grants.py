"""EMS staging ke liye: Container Apps aur Azure SQL free grants mein fit hoga ya nahi (sirf usage maths, prices nahi)."""
SEC_PER_MONTH = 30 * 24 * 3600

def container_apps(vcpu, mem_gib, replicas, active_hours_per_day, requests_per_month):
    active = active_hours_per_day * 3600 * 30 * replicas
    vcpu_s, gib_s = vcpu * active, mem_gib * active
    print(f"Container Apps: {replicas} replica x {vcpu} vCPU / {mem_gib} GiB, {active_hours_per_day} h/day active")
    for name, used, free in [("vCPU-seconds", vcpu_s, 180_000), ("GiB-seconds", gib_s, 360_000), ("requests", requests_per_month, 2_000_000)]:
        print(f"  {name:13} used={used:>12,.0f}  free={free:>10,}  -> {'FREE' if used <= free else f'billable {used-free:,.0f}'}")

def sql_serverless(avg_vcores_when_active, active_hours_per_day):
    used = avg_vcores_when_active * active_hours_per_day * 3600 * 30
    print(f"Azure SQL free offer: {avg_vcores_when_active} vCore avg, {active_hours_per_day} h/day active (baaki auto-pause)")
    print(f"  vCore-seconds used={used:,.0f}  free=100,000 -> {'FREE' if used <= 100_000 else 'limit cross: auto-pause ya billing'}")

container_apps(0.5, 1.0, 1, 2, 300_000)        # scale-to-zero, sirf office hours testing
container_apps(0.5, 1.0, 1, 24, 300_000)       # minReplicas=1 (hamesha on)
sql_serverless(0.5, 1.5)
sql_serverless(1.0, 8)
