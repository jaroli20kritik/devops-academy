`base/` = `samples/ems-kubernetes/k8s/base/` ki copy (GitOps repo mein yahi folder hota hai).
Demo ke liye `scripts/promote.py` sirf overlays ke image tags badalta hai.

Namespace object yahan nahi — Argo CD `CreateNamespace=true` se banata hai (PSA labels ke liye `managedNamespaceMetadata` use karo).
