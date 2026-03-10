# CKA Certification Roadmap for Linux Admins
> Certified Kubernetes Administrator | 2025 Edition (v1.34)

---

## 📋 Exam Quick Facts

| Detail | Info |
|---|---|
| **Format** | 100% hands-on CLI tasks (no MCQ) |
| **Duration** | 2 hours |
| **Questions** | ~17 tasks across 6 clusters |
| **Pass Score** | 66% |
| **Attempts** | 2 (one free retake) |
| **Cost** | $445 USD |
| **Open Book?** | Yes – kubernetes.io docs only |
| **Valid For** | 2 years |

---

## 🗺️ Exam Domains & Weightage (2025)

| Domain | Weight | Your Priority |
|---|---|---|
| **Troubleshooting** | 30% | 🔴 Highest |
| **Cluster Architecture, Installation & Config** | 25% | 🔴 High |
| **Services & Networking** | 20% | 🟠 High |
| **Workloads & Scheduling** | 15% | 🟡 Medium |
| **Storage** | 10% | 🟡 Medium |

---

## 🐧 Your Linux Admin Advantage

As a Linux Admin, you already know:
- ✅ `systemctl`, `journalctl`, `ps`, `top`, `netstat`, `ss`
- ✅ File permissions, users, namespaces, cgroups (K8s uses these!)
- ✅ Networking: iptables, routes, DNS, TCP/IP
- ✅ `vim`/`nano`, `grep`, `awk`, `sed`, `curl`
- ✅ SSH, certificates, PKI concepts

These are **directly transferable** to K8s administration.

---

## 📅 12-Week Study Plan

### Phase 1 – K8s Foundations (Weeks 1–3)

**Goal:** Understand K8s architecture from a sysadmin lens

| Topic | What to Learn |
|---|---|
| Container Basics | Docker/containerd, images, layers, namespaces, cgroups |
| K8s Architecture | kube-apiserver, etcd, scheduler, controller-manager, kubelet, kube-proxy |
| Core Objects | Pod, ReplicaSet, Deployment, Namespace, ConfigMap, Secret |
| `kubectl` CLI | get, describe, apply, delete, exec, logs, cp |
| YAML Manifests | apiVersion, kind, metadata, spec patterns |

**Linux Admin Tip:** K8s control plane components run as systemd services or static Pods. Use `systemctl status kubelet` and `crictl` just like you'd inspect any Linux service.

---

### Phase 2 – Core Admin Skills (Weeks 4–6)

**Goal:** Cluster setup and workload management

#### Cluster Architecture (25%)
```bash
# Install cluster with kubeadm (exam staple)
kubeadm init --pod-network-cidr=10.244.0.0/16
kubeadm join <control-plane-host>:<port> --token <token> --discovery-token-ca-cert-hash sha256:<hash>

# Upgrade cluster
kubeadm upgrade plan
kubeadm upgrade apply v1.34.0

# Backup & restore etcd
ETCDCTL_API=3 etcdctl snapshot save /backup/etcd-snapshot.db \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key
```

Key topics:
- `kubeadm` cluster install, upgrade, join nodes
- etcd backup and restore (critical exam task!)
- RBAC: Roles, ClusterRoles, RoleBindings
- ServiceAccounts, kubeconfig management
- Helm & Kustomize (new 2025 emphasis)
- Custom Resource Definitions (CRDs) & Operators

#### Workloads & Scheduling (15%)
```bash
# Imperative commands save time in exam
kubectl run nginx --image=nginx --dry-run=client -o yaml > pod.yaml
kubectl create deployment myapp --image=myapp:v1 --replicas=3
kubectl set image deployment/myapp myapp=myapp:v2
kubectl rollout status deployment/myapp
kubectl rollout undo deployment/myapp
```

Key topics:
- Deployments, DaemonSets, StatefulSets, Jobs, CronJobs
- Rolling updates, rollbacks
- Resource requests & limits
- Node selectors, taints/tolerations, affinity rules
- HPA (Horizontal Pod Autoscaler), VPA

---

### Phase 3 – Networking & Storage (Weeks 7–9)

**Goal:** The areas most different from traditional Linux admin

#### Services & Networking (20%)
```bash
# Service types
kubectl expose deployment myapp --port=80 --type=ClusterIP
kubectl expose deployment myapp --port=80 --type=NodePort
kubectl expose deployment myapp --port=80 --type=LoadBalancer

# Ingress
kubectl create ingress myingress --rule="host/path=service:port"

# Network policy (think: iptables but declarative)
kubectl apply -f networkpolicy.yaml

# DNS troubleshooting
kubectl run tmp --image=busybox --rm -it -- nslookup kubernetes
```

Key topics:
- ClusterIP, NodePort, LoadBalancer, ExternalName
- Ingress & **Gateway API** (new 2025 emphasis)
- CoreDNS configuration
- Network Policies (pod-to-pod traffic control)
- CNI plugins (Flannel, Calico, Cilium) – concepts
- `kube-proxy` modes (iptables/ipvs)

#### Storage (10%)
```bash
# PersistentVolume + PersistentVolumeClaim pattern
kubectl get pv,pvc
kubectl describe pvc my-claim

# StorageClass for dynamic provisioning
kubectl get storageclass
```

Key topics:
- PersistentVolumes (PV) and PersistentVolumeClaims (PVC)
- StorageClasses & dynamic provisioning
- Access modes: ReadWriteOnce, ReadWriteMany, ReadOnlyMany
- Reclaim policies: Retain, Delete, Recycle
- Volume types: emptyDir, hostPath, NFS, CSI

---

### Phase 4 – Troubleshooting Mastery (Weeks 10–11)

**Goal:** This is 30% of the exam – master it!

#### Systematic Troubleshooting Approach
```bash
# 1. Check pod status
kubectl get pods -A
kubectl describe pod <pod-name> -n <namespace>
kubectl logs <pod-name> -n <namespace> --previous

# 2. Check node status
kubectl get nodes
kubectl describe node <node-name>
ssh <node>
systemctl status kubelet
journalctl -u kubelet -f

# 3. Check cluster components (control plane)
kubectl get pods -n kube-system
kubectl logs -n kube-system kube-apiserver-<node>

# 4. Network debugging
kubectl exec -it <pod> -- curl http://service-name
kubectl run debug --image=nicolaka/netshoot --rm -it -- bash

# 5. Events
kubectl get events --sort-by='.metadata.creationTimestamp' -A
```

#### Common Exam Troubleshooting Scenarios
| Symptom | Where to Look |
|---|---|
| Pod in `CrashLoopBackOff` | `kubectl logs --previous`, check image, env vars |
| Pod in `Pending` | Node resources, taints, PVC binding issues |
| Pod in `ImagePullBackOff` | Image name typo, registry access, imagePullSecret |
| Node `NotReady` | `systemctl status kubelet`, `journalctl -u kubelet` |
| Service not reachable | Selector mismatch, port config, NetworkPolicy |
| Ingress not working | Ingress controller running?, backend service health |
| etcd issues | Check etcd pod logs in kube-system |

---

### Phase 5 – Mock Exams & Polish (Week 12)

- Take Killer.sh simulator (2 attempts included with exam)
- Time yourself – aim to finish in 90 min, review in 30 min
- Practice context switching: `kubectl config use-context <name>`
- Master `kubectl` aliases for speed

---

## ⚡ Exam Day Speed Tips

### Essential Aliases (set these first!)
```bash
alias k=kubectl
alias kgp='kubectl get pods'
alias kgs='kubectl get svc'
alias kgn='kubectl get nodes'
export do='--dry-run=client -o yaml'
export now='--force --grace-period=0'

# Auto-complete (already set in exam env)
source <(kubectl completion bash)
complete -F __start_kubectl k
```

### Context Switching (do this per question!)
```bash
kubectl config get-contexts
kubectl config use-context <context-name>
kubectl config current-context
```

### Generate YAML Quickly (don't write from scratch!)
```bash
# Pod
k run nginx --image=nginx $do > pod.yaml

# Deployment
k create deploy myapp --image=nginx --replicas=3 $do > deploy.yaml

# Service
k create svc clusterip my-svc --tcp=80:80 $do > svc.yaml

# ConfigMap
k create cm my-config --from-literal=key=value $do

# Secret
k create secret generic my-secret --from-literal=pass=secret $do
```

---

## 📚 Best Learning Resources

### Free
| Resource | URL | Use For |
|---|---|---|
| Official K8s Docs | kubernetes.io/docs | Exam reference + study |
| Killer.sh (free tier) | killer.sh | Hard practice scenarios |
| Play with K8s | labs.play-with-k8s.com | Free cluster sandbox |
| CKA GitHub Curriculum | github.com/cncf/curriculum | Official exam topics |

### Paid (Recommended)
| Resource | Best For |
|---|---|
| **Mumshad Mannambeth – KodeKloud CKA** | Best structured course for beginners |
| **Killer.sh Simulator** (included with exam) | Closest to real exam difficulty |
| **Linux Foundation LFS258** | Official course, bundled at $645 |

### Practice Environments
```bash
# Option 1: Minikube (laptop)
minikube start --nodes=2

# Option 2: kubeadm on VMs (most realistic)
# Use 1 control plane + 1 worker (VirtualBox/Vagrant)

# Option 3: Kind (Kubernetes in Docker)
kind create cluster --config kind-config.yaml

# Option 4: Cloud (GKE/EKS free tier)
# Good for testing but costs money
```

---

## 🔐 RBAC Cheat Sheet (Always in Exam)

```bash
# Create Role (namespace-scoped)
kubectl create role pod-reader \
  --verb=get,list,watch \
  --resource=pods \
  -n default

# Create ClusterRole (cluster-wide)
kubectl create clusterrole node-reader \
  --verb=get,list,watch \
  --resource=nodes

# Bind role to user
kubectl create rolebinding bob-pod-reader \
  --role=pod-reader \
  --user=bob \
  -n default

# Bind to ServiceAccount
kubectl create rolebinding sa-binding \
  --role=pod-reader \
  --serviceaccount=default:my-sa

# Test permissions
kubectl auth can-i get pods --as=bob -n default
kubectl auth can-i '*' '*' --as=system:serviceaccount:default:my-sa
```

---

## 📦 Helm & Kustomize Quick Reference (2025 Addition)

```bash
# Helm basics
helm repo add stable https://charts.helm.sh/stable
helm repo update
helm search repo nginx
helm install my-nginx stable/nginx-ingress
helm upgrade my-nginx stable/nginx-ingress --set replicas=3
helm rollback my-nginx 1
helm uninstall my-nginx
helm list

# Kustomize basics
kubectl apply -k ./overlay/production/
kubectl kustomize ./base/ | kubectl apply -f -
```

---

## 🏁 Pre-Exam Checklist

- [ ] Completed KodeKloud or equivalent course
- [ ] Practiced all 5 domains hands-on
- [ ] Taken both Killer.sh simulator attempts
- [ ] Can restore etcd from backup confidently
- [ ] Can set up kubeadm cluster from scratch
- [ ] Comfortable with RBAC, NetworkPolicy, Ingress
- [ ] Aliases and autocomplete are muscle memory
- [ ] Read Candidate Handbook from Linux Foundation
- [ ] Tested webcam, mic, internet connection
- [ ] ID ready (passport or government ID)
- [ ] Clean desk, single monitor setup

---

## 🎯 Score Strategy

Since you need **66% to pass** (~11/17 tasks):
1. **Skip hard questions** – don't spend 20 min on a 4% task
2. **Do high-weight tasks first** – Troubleshooting & Cluster Arch = 55%
3. **Always switch context** before starting each task
4. **Use `--dry-run=client -o yaml`** to generate manifests quickly
5. **Use official docs** – especially for CRDs, kubeadm, etcd restore syntax

---

*Good luck! Your Linux Admin background is a strong head start. Focus on the declarative YAML mindset and `kubectl` fluency and you'll be CKA-ready in 12 weeks.* 🚀
