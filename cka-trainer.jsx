import { useState } from "react";

const DOMAINS = [
  {
    id: "arch",
    code: "D1",
    weight: 25,
    title: "Cluster Architecture, Installation & Configuration",
    color: "#00ff9f",
    topics: [
      {
        id: "arch-1",
        title: "Kubernetes Architecture Overview",
        content: `## Kubernetes Architecture

### Control Plane Components
- **kube-apiserver** — Front-end for the K8s control plane. All kubectl commands hit here. Validates & configures API objects.
- **etcd** — Consistent, distributed key-value store. Holds ALL cluster state. Back it up religiously.
- **kube-scheduler** — Watches for unscheduled pods, assigns them to nodes based on resource reqs, affinity, taints.
- **kube-controller-manager** — Runs control loops (node controller, replication controller, endpoints controller, etc.)
- **cloud-controller-manager** — Cloud-specific control logic (optional, used in managed clouds).

### Node Components
- **kubelet** — Agent on every node. Ensures containers in pods are running. Talks to container runtime.
- **kube-proxy** — Maintains network rules on nodes. Implements part of the Service concept.
- **Container Runtime** — Docker (deprecated), **containerd** (default), CRI-O.

### Communication Flow
\`\`\`
kubectl → API Server → etcd (store)
                    → Scheduler (new pods)
                    → Controller Manager (reconcile)
API Server ← kubelet (node status, pod status)
\`\`\`

### Key Ports to Remember
| Component | Port |
|-----------|------|
| API Server | 6443 |
| etcd | 2379-2380 |
| Scheduler | 10259 |
| Controller Manager | 10257 |
| kubelet | 10250 |
| kube-proxy | 10256 |`,
        labs: [
          "List all control plane pods: `kubectl get pods -n kube-system`",
          "Check etcd health: `kubectl exec -n kube-system etcd-<node> -- etcdctl endpoint health --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key`",
          "View component status: `kubectl get componentstatuses`",
          "Find the container runtime on a node: `kubectl get node <node> -o jsonpath='{.status.nodeInfo.containerRuntimeVersion}'`"
        ],
        questions: [
          { q: "What component stores the state of the entire cluster?", a: "etcd — it's the single source of truth for all cluster data." },
          { q: "Which control plane component is responsible for assigning pods to nodes?", a: "kube-scheduler watches for pods with no assigned node and selects the best node based on resource requirements, policies, and constraints." },
          { q: "A pod is in Pending state. What is the FIRST component you'd check?", a: "kube-scheduler — it may have failed to find a suitable node. Check: kubectl describe pod <pod> and look at Events." }
        ]
      },
      {
        id: "arch-2",
        title: "kubeadm Cluster Bootstrap",
        content: `## Bootstrapping with kubeadm

### Pre-flight Checklist
\`\`\`bash
# Disable swap (REQUIRED)
swapoff -a
sed -i '/ swap / s/^/#/' /etc/fstab

# Load required kernel modules
cat <<EOF | sudo tee /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF
modprobe overlay
modprobe br_netfilter

# Sysctl settings
cat <<EOF | sudo tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sysctl --system

# Install containerd, kubelet, kubeadm, kubectl
apt-get install -y kubelet kubeadm kubectl
apt-mark hold kubelet kubeadm kubectl
\`\`\`

### Init Control Plane
\`\`\`bash
kubeadm init \\
  --pod-network-cidr=10.244.0.0/16 \\
  --apiserver-advertise-address=<CONTROL_PLANE_IP>

# Configure kubectl
mkdir -p $HOME/.kube
cp /etc/kubernetes/admin.conf $HOME/.kube/config
chown $(id -u):$(id -g) $HOME/.kube/config

# Install CNI (e.g., Flannel)
kubectl apply -f https://raw.githubusercontent.com/flannel-io/flannel/master/Documentation/kube-flannel.yml
\`\`\`

### Join Worker Nodes
\`\`\`bash
# On control plane — generate token
kubeadm token create --print-join-command

# On worker node — run the output
kubeadm join <CONTROL_PLANE_IP>:6443 --token <token> \\
  --discovery-token-ca-cert-hash sha256:<hash>
\`\`\`

### Upgrade Cluster
\`\`\`bash
# Control plane
apt-get update && apt-get install -y kubeadm=1.29.x-00
kubeadm upgrade plan
kubeadm upgrade apply v1.29.x
apt-get install -y kubelet=1.29.x-00 kubectl=1.29.x-00
systemctl restart kubelet

# Workers
kubectl drain <node> --ignore-daemonsets
# On worker: apt-get upgrade kubeadm kubelet kubectl + kubeadm upgrade node + restart kubelet
kubectl uncordon <node>
\`\`\``,
        labs: [
          "Check kubeadm init requirements: `kubeadm init --dry-run`",
          "Verify node is Ready after join: `kubectl get nodes`",
          "Check kubelet status: `systemctl status kubelet`",
          "View kubeadm config: `kubeadm config print init-defaults`"
        ],
        questions: [
          { q: "What must be disabled before initializing a K8s cluster with kubeadm?", a: "Swap must be disabled. K8s requires swap off for deterministic memory management. Use: swapoff -a and remove from /etc/fstab." },
          { q: "How do you upgrade only the control plane without upgrading workers?", a: "Run: kubeadm upgrade plan → kubeadm upgrade apply v1.x.x on the control plane. Workers use: kubeadm upgrade node after draining." },
          { q: "A worker node shows NotReady. What's your first check?", a: "Check kubelet: systemctl status kubelet and journalctl -u kubelet. Also check kubectl describe node <node> for conditions." }
        ]
      },
      {
        id: "arch-3",
        title: "RBAC & Certificates",
        content: `## RBAC (Role-Based Access Control)

### Core Objects
- **Role** — Namespace-scoped permissions
- **ClusterRole** — Cluster-wide permissions
- **RoleBinding** — Binds Role to a user/group/SA (namespace)
- **ClusterRoleBinding** — Binds ClusterRole cluster-wide

### Create Role + Binding
\`\`\`yaml
# Role: read pods in 'dev' namespace
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  namespace: dev
  name: pod-reader
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get", "watch", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: read-pods
  namespace: dev
subjects:
- kind: User
  name: jane
  apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: Role
  name: pod-reader
  apiGroup: rbac.authorization.k8s.io
\`\`\`

### Useful Commands
\`\`\`bash
# Check permissions
kubectl auth can-i create pods --as=jane -n dev
kubectl auth can-i "*" "*"   # am I admin?

# Inspect roles
kubectl get roles,rolebindings -n dev
kubectl describe clusterrole admin

# Create imperatively
kubectl create role pod-reader --verb=get,list,watch --resource=pods -n dev
kubectl create rolebinding read-pods --role=pod-reader --user=jane -n dev
\`\`\`

## TLS Certificates
\`\`\`bash
# View API server cert
openssl x509 -in /etc/kubernetes/pki/apiserver.crt -text -noout

# Certificate Sign Request workflow
openssl genrsa -out jane.key 2048
openssl req -new -key jane.key -subj "/CN=jane/O=dev" -out jane.csr

# Create CertificateSigningRequest in K8s
cat jane.csr | base64 | tr -d '\\n'   # encode it

kubectl certificate approve <csr-name>
kubectl get csr
\`\`\`

## etcd Backup & Restore
\`\`\`bash
# Backup
ETCDCTL_API=3 etcdctl snapshot save /opt/etcd-backup.db \\
  --endpoints=https://127.0.0.1:2379 \\
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \\
  --cert=/etc/kubernetes/pki/etcd/server.crt \\
  --key=/etc/kubernetes/pki/etcd/server.key

# Restore
ETCDCTL_API=3 etcdctl snapshot restore /opt/etcd-backup.db \\
  --data-dir=/var/lib/etcd-restore
# Update etcd manifest to point to new data-dir
\`\`\``,
        labs: [
          "Check what you can do: `kubectl auth can-i --list`",
          "Create a ServiceAccount and bind a role: `kubectl create sa mysa -n default && kubectl create rolebinding mysa-binding --role=pod-reader --serviceaccount=default:mysa -n default`",
          "View certificate expiry: `kubeadm certs check-expiration`",
          "Backup etcd to /tmp/etcd-snapshot.db"
        ],
        questions: [
          { q: "What's the difference between a Role and a ClusterRole?", a: "Role is namespace-scoped (applies within one namespace). ClusterRole is cluster-wide and can also be used with RoleBindings to grant namespace-scoped permissions." },
          { q: "How do you verify if user 'dev-user' can delete pods in namespace 'staging'?", a: "kubectl auth can-i delete pods --as=dev-user -n staging" },
          { q: "Where are the cluster certificates stored by default in a kubeadm cluster?", a: "/etc/kubernetes/pki/ for control plane certs. etcd certs are in /etc/kubernetes/pki/etcd/" }
        ]
      }
    ]
  },
  {
    id: "workloads",
    code: "D2",
    weight: 15,
    title: "Workloads & Scheduling",
    color: "#00d4ff",
    topics: [
      {
        id: "wl-1",
        title: "Deployments, DaemonSets & StatefulSets",
        content: `## Workload Resources

### Deployment
\`\`\`bash
# Imperative
kubectl create deployment nginx --image=nginx:1.25 --replicas=3

# Scale
kubectl scale deployment nginx --replicas=5

# Rolling update
kubectl set image deployment/nginx nginx=nginx:1.26
kubectl rollout status deployment/nginx
kubectl rollout history deployment/nginx
kubectl rollout undo deployment/nginx          # rollback
kubectl rollout undo deployment/nginx --to-revision=2

# Pause/Resume
kubectl rollout pause deployment/nginx
kubectl rollout resume deployment/nginx
\`\`\`

### Deployment Strategy
\`\`\`yaml
spec:
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1         # Extra pods above desired
      maxUnavailable: 0   # No downtime
  # OR
  strategy:
    type: Recreate        # Kill all, then create new
\`\`\`

### DaemonSet
- Runs ONE pod per node (or subset via nodeSelector)
- Used for: log collectors (fluentd), monitoring agents (node-exporter), CNI plugins
\`\`\`yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: log-agent
spec:
  selector:
    matchLabels:
      app: log-agent
  template:
    metadata:
      labels:
        app: log-agent
    spec:
      containers:
      - name: log-agent
        image: fluentd:latest
\`\`\`

### StatefulSet
- Ordered, stable pod names (pod-0, pod-1, pod-2)
- Stable network identity + persistent storage
- Used for: databases (MySQL, Cassandra), Zookeeper
\`\`\`bash
kubectl get statefulsets
kubectl scale statefulset mysql --replicas=3
\`\`\``,
        labs: [
          "Create a deployment: `kubectl create deployment web --image=nginx --replicas=3 -n default`",
          "Perform rolling update & watch: `kubectl set image deploy/web nginx=nginx:alpine && kubectl rollout status deploy/web`",
          "Simulate rollback: `kubectl rollout undo deployment/web`",
          "Write a DaemonSet manifest that runs busybox on every node"
        ],
        questions: [
          { q: "A deployment update is stuck. How do you roll it back to revision 1?", a: "kubectl rollout undo deployment/<name> --to-revision=1" },
          { q: "What is the difference between a DaemonSet and a Deployment?", a: "Deployment manages a desired replica count across available nodes. DaemonSet ensures exactly one pod runs on each (or specified) node — doesn't use replica count." },
          { q: "How do you pause a deployment rollout mid-way to inspect?", a: "kubectl rollout pause deployment/<name> — This stops the rollout. Use kubectl rollout resume to continue." }
        ]
      },
      {
        id: "wl-2",
        title: "Scheduling: Taints, Tolerations & Affinity",
        content: `## Advanced Scheduling

### Taints & Tolerations
- **Taint** — Applied to a NODE. Repels pods that don't tolerate it.
- **Toleration** — Applied to a POD. Allows pod to schedule on tainted nodes.

\`\`\`bash
# Taint a node
kubectl taint nodes node1 app=blue:NoSchedule
kubectl taint nodes node1 app=blue:NoExecute    # evicts existing pods too
kubectl taint nodes node1 app=blue:PreferNoSchedule

# Remove taint
kubectl taint nodes node1 app=blue:NoSchedule-
\`\`\`

\`\`\`yaml
# Pod toleration
spec:
  tolerations:
  - key: "app"
    operator: "Equal"
    value: "blue"
    effect: "NoSchedule"
\`\`\`

### Node Affinity (prefer/require node)
\`\`\`yaml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
        - matchExpressions:
          - key: size
            operator: In
            values: ["large", "medium"]
      preferredDuringSchedulingIgnoredDuringExecution:
      - weight: 1
        preference:
          matchExpressions:
          - key: size
            operator: In
            values: ["large"]
\`\`\`

### Pod Affinity / Anti-Affinity
\`\`\`yaml
# Schedule pod NEAR pods with label app=web
affinity:
  podAffinity:
    requiredDuringSchedulingIgnoredDuringExecution:
    - labelSelector:
        matchLabels:
          app: web
      topologyKey: kubernetes.io/hostname

# Schedule pod AWAY from other pods with same label
  podAntiAffinity:
    preferredDuringSchedulingIgnoredDuringExecution:
    - weight: 100
      podAffinityTerm:
        labelSelector:
          matchLabels:
            app: myapp
        topologyKey: kubernetes.io/hostname
\`\`\`

### Resource Requests & Limits
\`\`\`yaml
resources:
  requests:
    memory: "64Mi"
    cpu: "250m"
  limits:
    memory: "128Mi"
    cpu: "500m"
\`\`\`

### Static Pods
- Managed by kubelet directly, no API server needed
- Manifests in: \`/etc/kubernetes/manifests/\`
- Control plane pods (apiserver, etcd, scheduler, controller-manager) are static pods!`,
        labs: [
          "Taint node01 with `env=prod:NoSchedule`, then create a pod that tolerates it",
          "Label a node `kubectl label node node01 disk=ssd` then write a pod with nodeSelector",
          "Create a pod with 100m CPU request and 200Mi memory limit",
          "Find the static pod manifests: `ls /etc/kubernetes/manifests/`"
        ],
        questions: [
          { q: "A pod is stuck in Pending. kubectl describe shows 'node(s) had taints that pod didn't tolerate'. What do you do?", a: "Either: (1) Add a toleration to the pod spec matching the taint, or (2) Remove the taint from the node with: kubectl taint nodes <node> <key>:<effect>-" },
          { q: "What's the difference between nodeSelector and nodeAffinity?", a: "nodeSelector is a simple key=value match. nodeAffinity supports operators (In, NotIn, Exists, Gt, etc.) and supports preferred (soft) rules — more expressive and flexible." },
          { q: "How do you manually assign a pod to a specific node without using taints/affinity?", a: "Set spec.nodeName: <nodeName> in the pod spec — this bypasses the scheduler entirely." }
        ]
      }
    ]
  },
  {
    id: "networking",
    code: "D3",
    weight: 20,
    title: "Services & Networking",
    color: "#ff6b35",
    topics: [
      {
        id: "net-1",
        title: "Services: ClusterIP, NodePort, LoadBalancer",
        content: `## Kubernetes Services

### Service Types
| Type | Access | Use Case |
|------|--------|----------|
| ClusterIP | Internal only | Inter-pod communication |
| NodePort | Node IP + Port | Dev/testing external access |
| LoadBalancer | External LB IP | Production cloud external access |
| ExternalName | DNS CNAME | Proxy to external service |

### ClusterIP (default)
\`\`\`bash
kubectl expose deployment nginx --port=80 --target-port=8080
kubectl expose deployment nginx --port=80 --type=ClusterIP
\`\`\`

### NodePort (30000–32767)
\`\`\`yaml
apiVersion: v1
kind: Service
metadata:
  name: my-svc
spec:
  type: NodePort
  selector:
    app: myapp
  ports:
  - port: 80        # Service port (ClusterIP)
    targetPort: 8080 # Container port
    nodePort: 30080  # External port on node
\`\`\`

### DNS in Kubernetes
Every service gets a DNS name:
\`\`\`
<service>.<namespace>.svc.cluster.local
\`\`\`
Pods can reach services by:
- Same namespace: \`http://my-svc\`
- Cross-namespace: \`http://my-svc.other-ns\`
- FQDN: \`http://my-svc.other-ns.svc.cluster.local\`

### Endpoints
\`\`\`bash
kubectl get endpoints my-svc
# If empty → selector labels don't match pod labels!
\`\`\`

## Ingress
\`\`\`yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: my-ingress
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  ingressClassName: nginx
  rules:
  - host: myapp.example.com
    http:
      paths:
      - path: /api
        pathType: Prefix
        backend:
          service:
            name: api-svc
            port:
              number: 80
      - path: /
        pathType: Prefix
        backend:
          service:
            name: web-svc
            port:
              number: 80
\`\`\`

## NetworkPolicy
\`\`\`yaml
# Only allow pods with label role=frontend to access port 80
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-frontend
spec:
  podSelector:
    matchLabels:
      app: db
  policyTypes:
  - Ingress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          role: frontend
    ports:
    - protocol: TCP
      port: 5432
\`\`\``,
        labs: [
          "Expose a deployment as NodePort: `kubectl expose deploy/nginx --type=NodePort --port=80`",
          "Test DNS resolution: `kubectl run tmp --image=busybox --rm -it -- nslookup nginx.default.svc.cluster.local`",
          "Create a NetworkPolicy that denies all ingress to a namespace",
          "Debug a service: `kubectl get endpoints <svc>` — check if pods are listed"
        ],
        questions: [
          { q: "A service has no endpoints. What's likely wrong?", a: "The service selector labels don't match the pod labels. Check: kubectl describe svc <name> (look at Selector) vs kubectl get pods --show-labels." },
          { q: "What port range is valid for NodePort services?", a: "30000–32767 (default range, configurable via --service-node-port-range on apiserver)." },
          { q: "How does a pod in namespace 'app' reach a service called 'db' in namespace 'data'?", a: "Use the cross-namespace DNS: http://db.data.svc.cluster.local or http://db.data" }
        ]
      },
      {
        id: "net-2",
        title: "CoreDNS & CNI",
        content: `## CoreDNS

CoreDNS is the default DNS server in K8s clusters.

\`\`\`bash
# Check CoreDNS pods
kubectl get pods -n kube-system -l k8s-app=kube-dns

# View CoreDNS config
kubectl describe configmap coredns -n kube-system

# Test DNS from a pod
kubectl run dnstest --image=busybox --rm -it -- nslookup kubernetes.default
\`\`\`

### CoreDNS ConfigMap (Corefile)
\`\`\`
.:53 {
    errors
    health
    kubernetes cluster.local in-addr.arpa ip6.arpa {
       pods insecure
       fallthrough in-addr.arpa ip6.arpa
    }
    prometheus :9153
    forward . /etc/resolv.conf
    cache 30
    loop
    reload
    loadbalance
}
\`\`\`

## CNI (Container Network Interface)
CNI plugins implement pod-to-pod networking:
- **Flannel** — Simple, uses VXLAN overlay. Good for beginners.
- **Calico** — Supports NetworkPolicy, BGP routing. Production favorite.
- **Weave** — Mesh networking.
- **Cilium** — eBPF-based, high performance.

\`\`\`bash
# Check CNI config
ls /etc/cni/net.d/
cat /etc/cni/net.d/10-flannel.conflist

# Check CNI plugin binaries
ls /opt/cni/bin/

# Verify pod network is working
kubectl get pods -n kube-system
# CNI pods (flannel, calico-node, etc.) must be Running
\`\`\`

## kube-proxy
Maintains iptables/IPVS rules for Service → Pod routing.
\`\`\`bash
kubectl get pods -n kube-system | grep kube-proxy
kubectl logs -n kube-system kube-proxy-<id>
\`\`\``,
        labs: [
          "Test DNS: `kubectl run test --image=busybox --rm -it -- nslookup kubernetes`",
          "Check CNI is installed: `ls /opt/cni/bin/`",
          "View CoreDNS logs: `kubectl logs -n kube-system -l k8s-app=kube-dns`",
          "Trace a NetworkPolicy: create a deny-all policy then selectively allow"
        ],
        questions: [
          { q: "Pods can't resolve DNS names. What do you check first?", a: "1. Are CoreDNS pods running? kubectl get pods -n kube-system -l k8s-app=kube-dns. 2. Check CoreDNS logs. 3. Check /etc/resolv.conf inside the pod points to cluster DNS IP." },
          { q: "What is the CNI responsible for?", a: "CNI plugins handle pod networking: assigning IP addresses to pods, setting up routes so pods can communicate across nodes. Without CNI, pods stay in ContainerCreating state." },
          { q: "How do you find the cluster DNS IP?", a: "kubectl get svc -n kube-system kube-dns — the ClusterIP is the DNS server IP (typically 10.96.0.10)." }
        ]
      }
    ]
  },
  {
    id: "storage",
    code: "D4",
    weight: 10,
    title: "Storage",
    color: "#b44dff",
    topics: [
      {
        id: "stor-1",
        title: "PV, PVC & StorageClasses",
        content: `## Kubernetes Storage

### PersistentVolume (PV)
Cluster-wide storage resource. Admin-created.
\`\`\`yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: pv-data
spec:
  capacity:
    storage: 10Gi
  accessModes:
    - ReadWriteOnce      # RWO: one node at a time
    # ReadOnlyMany       # ROX: many nodes read
    # ReadWriteMany      # RWX: many nodes read/write
  persistentVolumeReclaimPolicy: Retain  # or Delete, Recycle
  hostPath:
    path: /mnt/data
\`\`\`

### PersistentVolumeClaim (PVC)
User request for storage.
\`\`\`yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: my-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 5Gi
  storageClassName: standard   # omit to use default
\`\`\`

### Using PVC in a Pod
\`\`\`yaml
spec:
  volumes:
  - name: data
    persistentVolumeClaim:
      claimName: my-pvc
  containers:
  - name: app
    image: nginx
    volumeMounts:
    - mountPath: /data
      name: data
\`\`\`

### StorageClass (Dynamic Provisioning)
\`\`\`yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast
provisioner: kubernetes.io/no-provisioner   # or cloud provider
volumeBindingMode: WaitForFirstConsumer
reclaimPolicy: Delete
\`\`\`

\`\`\`bash
kubectl get pv,pvc
kubectl get storageclass
kubectl describe pvc my-pvc    # check events for binding issues

# PVC stuck Pending?
# 1. No matching PV (capacity/accessMode mismatch)
# 2. StorageClass doesn't exist
# 3. Provisioner not running
\`\`\`

### Volume Types
| Type | Use Case |
|------|----------|
| emptyDir | Temp storage, pod lifetime |
| hostPath | Node filesystem (dev only) |
| configMap/secret | Config injection |
| persistentVolumeClaim | Persistent storage |
| nfs | Shared network storage |`,
        labs: [
          "Create a PV with 1Gi hostPath, create a PVC for it, mount it in a pod",
          "Check PVC binding: `kubectl get pvc` — should show Bound",
          "Write data into a pod's volume, delete the pod, recreate it, verify data persists",
          "Check the default StorageClass: `kubectl get storageclass`"
        ],
        questions: [
          { q: "A PVC is stuck in Pending state. What are the possible causes?", a: "1. No PV matches the request (capacity or accessMode). 2. StorageClass doesn't exist or has no provisioner. 3. Dynamic provisioner pod is not running. Check: kubectl describe pvc <name>." },
          { q: "What does ReclaimPolicy: Retain mean?", a: "When the PVC is deleted, the PV is NOT deleted — it's kept in Released state. Data is preserved. Admin must manually reclaim or reuse the PV." },
          { q: "What's the difference between emptyDir and hostPath?", a: "emptyDir lives as long as the pod — data is lost when pod terminates. hostPath persists on the node filesystem across pod restarts, but is tied to a specific node." }
        ]
      }
    ]
  },
  {
    id: "troubleshoot",
    code: "D5",
    weight: 30,
    title: "Troubleshooting",
    color: "#ff3860",
    topics: [
      {
        id: "ts-1",
        title: "Pod & Node Troubleshooting",
        content: `## Troubleshooting Methodology

### The Golden Sequence
\`\`\`bash
# 1. Get overview
kubectl get pods -A          # all namespaces
kubectl get nodes

# 2. Describe the resource
kubectl describe pod <name> -n <ns>
kubectl describe node <name>

# 3. Check logs
kubectl logs <pod> -n <ns>
kubectl logs <pod> -c <container>     # specific container
kubectl logs <pod> --previous        # crashed container

# 4. Execute into container
kubectl exec -it <pod> -- /bin/sh
kubectl exec -it <pod> -c <container> -- bash

# 5. Check events
kubectl get events -n <ns> --sort-by='.lastTimestamp'
\`\`\`

### Common Pod States
| State | Cause | Fix |
|-------|-------|-----|
| Pending | No node / resource issue / PVC unbound | Check describe, taints, resources |
| CrashLoopBackOff | App crashing repeatedly | kubectl logs --previous |
| ImagePullBackOff | Image not found / wrong tag / auth | Check image name, imagePullSecrets |
| OOMKilled | Out of memory | Increase memory limit |
| Error | Container exited with error | kubectl logs |
| Terminating (stuck) | Finalizers blocking deletion | kubectl patch pod <name> -p '{"metadata":{"finalizers":[]}}' |

### Node Troubleshooting
\`\`\`bash
kubectl describe node <name>     # look at Conditions & Taints
kubectl get node <name> -o yaml

# On the node itself
systemctl status kubelet
journalctl -u kubelet -f
journalctl -u kubelet | tail -50

# Check disk/memory pressure
df -h
free -m
\`\`\`

### Application Connectivity Issues
\`\`\`bash
# Can pod reach the service?
kubectl exec -it <pod> -- curl http://<svc>.<ns>.svc.cluster.local

# Is the service selecting the right pods?
kubectl get endpoints <svc>
kubectl get pods -l <selector>

# Test from a temp pod
kubectl run test --image=busybox --rm -it -- wget -qO- http://my-svc
\`\`\`

### Control Plane Issues
\`\`\`bash
# Check control plane pods
kubectl get pods -n kube-system

# Static pod logs (when apiserver is down)
crictl ps
crictl logs <container-id>
journalctl -u kubelet
cat /var/log/pods/kube-system_kube-apiserver*/kube-apiserver/*.log
\`\`\`

### Useful One-Liners
\`\`\`bash
# All non-running pods
kubectl get pods -A --field-selector=status.phase!=Running

# Pods on a specific node
kubectl get pods -A --field-selector spec.nodeName=node01

# Sort events by time
kubectl get events -A --sort-by='.lastTimestamp' | tail -20

# Resource usage
kubectl top pods -A
kubectl top nodes
\`\`\``,
        labs: [
          "Create a pod with a wrong image tag, observe ImagePullBackOff, fix it",
          "Create a pod that exceeds memory limit (use `stress`), observe OOMKilled",
          "Deliberately break kubelet: `systemctl stop kubelet` on a node, observe node NotReady, fix it",
          "Trace a broken service: wrong selector labels, use endpoints to debug"
        ],
        questions: [
          { q: "A pod shows CrashLoopBackOff. What do you do?", a: "kubectl logs <pod> --previous — this shows logs from the LAST run before it crashed. Also kubectl describe pod for Events and exit codes." },
          { q: "A node shows NotReady. What's your diagnostic sequence?", a: "1. kubectl describe node <name> (look at Conditions). 2. SSH to node: systemctl status kubelet. 3. journalctl -u kubelet -f for errors. 4. Check disk/memory: df -h, free -m." },
          { q: "How do you find which pods are consuming the most CPU?", a: "kubectl top pods -A --sort-by=cpu — requires metrics-server to be running." }
        ]
      }
    ]
  }
];

const MOCK_EXAM = [
  { id: 1, domain: "D5", difficulty: "Medium", time: 8, q: "A pod named 'web-pod' in namespace 'production' is in CrashLoopBackOff. Investigate the issue and fix it so the pod runs successfully.", hint: "Start with kubectl logs web-pod -n production --previous", answer: "kubectl logs web-pod -n production --previous → identify the error → fix the root cause (wrong command, bad env var, missing configmap, etc.) → kubectl describe pod web-pod -n production for more context" },
  { id: 2, domain: "D1", difficulty: "Hard", time: 12, q: "Create a backup of the etcd cluster to /opt/etcd-backup.db. The etcd is running as a static pod on the control plane node.", hint: "Use etcdctl with the correct certs from /etc/kubernetes/pki/etcd/", answer: "ETCDCTL_API=3 etcdctl snapshot save /opt/etcd-backup.db --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key" },
  { id: 3, domain: "D3", difficulty: "Medium", time: 10, q: "Create a NetworkPolicy in namespace 'hr' that allows ingress to pods with label 'app=payroll' ONLY from pods with label 'app=hr-frontend' on port 5432.", hint: "Use podSelector for both the target and the source", answer: "Create NetworkPolicy with podSelector matching app=payroll, ingress from podSelector matching app=hr-frontend, port 5432." },
  { id: 4, domain: "D2", difficulty: "Easy", time: 6, q: "A deployment 'nginx-deploy' in namespace 'web' was accidentally updated to use image 'nginx:broken'. Roll it back to the previous version.", hint: "kubectl rollout undo", answer: "kubectl rollout undo deployment/nginx-deploy -n web — verify with kubectl rollout status deployment/nginx-deploy -n web" },
  { id: 5, domain: "D4", difficulty: "Medium", time: 8, q: "Create a PersistentVolume named 'pv-log' with 100Mi capacity, accessMode ReadWriteMany, hostPath /pv/log. Then create a PVC 'pvc-log' claiming 50Mi from it.", hint: "Access modes must match between PV and PVC", answer: "Create PV with ReadWriteMany and 100Mi. Create PVC with ReadWriteMany and 50Mi. kubectl get pvc should show Bound." },
  { id: 6, domain: "D1", difficulty: "Hard", time: 15, q: "Create a user 'dev-user' with the following permissions in namespace 'development': can get, list, create pods; cannot delete. Create the appropriate Role and RoleBinding.", hint: "kubectl create role + kubectl create rolebinding", answer: "kubectl create role dev-role --verb=get,list,create --resource=pods -n development && kubectl create rolebinding dev-binding --role=dev-role --user=dev-user -n development" },
  { id: 7, domain: "D2", difficulty: "Medium", time: 10, q: "Taint node 'node02' with 'env=prod:NoSchedule'. Then create a pod that tolerates this taint and verify it schedules on node02.", hint: "kubectl taint nodes + spec.tolerations in pod YAML", answer: "kubectl taint nodes node02 env=prod:NoSchedule. Pod spec needs tolerations: [{key: env, operator: Equal, value: prod, effect: NoSchedule}] and optionally nodeName: node02." },
  { id: 8, domain: "D5", difficulty: "Hard", time: 15, q: "The kube-apiserver is down on the control plane node. Diagnose the issue using crictl and static pod manifests, and restore it to working order.", hint: "Check /etc/kubernetes/manifests/kube-apiserver.yaml for misconfigurations", answer: "crictl ps -a | grep apiserver → crictl logs <id> → check /etc/kubernetes/manifests/kube-apiserver.yaml for wrong flags/certs → fix the manifest → kubelet will restart the static pod automatically." }
];

export default function CKATrainer() {
  const [view, setView] = useState("dashboard");
  const [activeDomain, setActiveDomain] = useState(null);
  const [activeTopic, setActiveTopic] = useState(null);
  const [activeTab, setActiveTab] = useState("content");
  const [progress, setProgress] = useState({});
  const [examMode, setExamMode] = useState(false);
  const [examQ, setExamQ] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [examScore, setExamScore] = useState(0);
  const [examDone, setExamDone] = useState(false);
  const [expandedQ, setExpandedQ] = useState(null);

  const totalTopics = DOMAINS.reduce((a, d) => a + d.topics.length, 0);
  const completedTopics = Object.values(progress).filter(Boolean).length;

  const markDone = (id) => setProgress(p => ({ ...p, [id]: !p[id] }));

  const startExam = () => {
    setExamQ(0); setShowHint(false); setShowAnswer(false);
    setExamScore(0); setExamDone(false); setExamMode(true);
  };

  const nextExamQ = (correct) => {
    if (correct) setExamScore(s => s + 1);
    setShowHint(false); setShowAnswer(false);
    if (examQ + 1 >= MOCK_EXAM.length) setExamDone(true);
    else setExamQ(q => q + 1);
  };

  const renderMarkdown = (text) => {
    return text
      .split('\n')
      .map((line, i) => {
        if (line.startsWith('### ')) return <h3 key={i} style={{color:'#00ff9f',margin:'16px 0 6px',fontFamily:'monospace',fontSize:13}}>{line.slice(4)}</h3>;
        if (line.startsWith('## ')) return <h2 key={i} style={{color:'#fff',margin:'20px 0 8px',fontFamily:'monospace',fontSize:15,borderBottom:'1px solid #333',paddingBottom:4}}>{line.slice(3)}</h2>;
        if (line.startsWith('# ')) return <h1 key={i} style={{color:'#00ff9f',margin:'0 0 12px',fontFamily:'monospace',fontSize:17}}>{line.slice(2)}</h1>;
        if (line.match(/^\|.+\|$/)) return <div key={i} style={{fontFamily:'monospace',fontSize:12,color:'#aaa',marginLeft:8}}>{line}</div>;
        if (line.startsWith('- **') || line.startsWith('- ')) {
          const content = line.slice(2).replace(/\*\*(.*?)\*\*/g, '<strong style="color:#00d4ff">$1</strong>');
          return <li key={i} style={{color:'#ccc',fontSize:13,marginLeft:16,marginBottom:2}} dangerouslySetInnerHTML={{__html:content}} />;
        }
        if (line.trim() === '' ) return <br key={i} />;
        if (line.includes('```')) return null;
        const formatted = line.replace(/\*\*(.*?)\*\*/g, '<strong style="color:#00d4ff">$1</strong>').replace(/`(.*?)`/g, '<code style="background:#1a1a2e;color:#00ff9f;padding:1px 5px;border-radius:3px;font-size:12px">$1</code>');
        return <p key={i} style={{color:'#ccc',fontSize:13,margin:'3px 0'}} dangerouslySetInnerHTML={{__html:formatted}} />;
      }).filter(Boolean);
  };

  const diffColor = {Easy:'#00ff9f',Medium:'#ffaa00',Hard:'#ff3860'};

  return (
    <div style={{
      background:'#0a0a0f',
      minHeight:'100vh',
      color:'#e0e0e0',
      fontFamily:'"JetBrains Mono", "Fira Code", monospace',
      display:'flex',
      flexDirection:'column'
    }}>
      {/* Header */}
      <div style={{
        background:'linear-gradient(135deg, #0d0d1a 0%, #111128 100%)',
        borderBottom:'1px solid #1a1a3e',
        padding:'12px 24px',
        display:'flex',
        alignItems:'center',
        justifyContent:'space-between',
        position:'sticky',top:0,zIndex:100
      }}>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <div style={{background:'#00ff9f',color:'#000',padding:'3px 10px',borderRadius:4,fontWeight:700,fontSize:13,letterSpacing:2}}>CKA</div>
          <span style={{color:'#666',fontSize:11}}>CERTIFIED KUBERNETES ADMINISTRATOR</span>
        </div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          <div style={{fontSize:11,color:'#555'}}>
            PROGRESS: <span style={{color:'#00ff9f'}}>{completedTopics}/{totalTopics}</span> topics
          </div>
          <div style={{
            width:100,height:6,background:'#1a1a2e',borderRadius:3,overflow:'hidden'
          }}>
            <div style={{width:`${(completedTopics/totalTopics)*100}%`,height:'100%',background:'linear-gradient(90deg,#00ff9f,#00d4ff)',borderRadius:3,transition:'width 0.3s'}} />
          </div>
        </div>
        <div style={{display:'flex',gap:6}}>
          {['dashboard','study','exam'].map(v => (
            <button key={v} onClick={()=>{setView(v);if(v==='study'&&!activeDomain){setActiveDomain(DOMAINS[0]);setActiveTopic(DOMAINS[0].topics[0]);}}} style={{
              background:view===v?'#1a1a3e':'transparent',
              color:view===v?'#00ff9f':'#555',
              border:`1px solid ${view===v?'#00ff9f':'#222'}`,
              padding:'4px 12px',borderRadius:4,cursor:'pointer',fontSize:11,
              textTransform:'uppercase',letterSpacing:1
            }}>{v}</button>
          ))}
        </div>
      </div>

      {/* Dashboard */}
      {view === 'dashboard' && (
        <div style={{padding:32,maxWidth:1100,margin:'0 auto',width:'100%'}}>
          <div style={{marginBottom:32}}>
            <h1 style={{fontSize:28,fontWeight:700,color:'#fff',margin:'0 0 8px'}}>
              CKA Exam Prep <span style={{color:'#00ff9f'}}>_</span>
            </h1>
            <p style={{color:'#555',fontSize:13}}>Performance-based | 2 hours | 17 questions | 66% to pass | Open docs allowed</p>
          </div>

          {/* Exam domains */}
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:16,marginBottom:32}}>
            {DOMAINS.map(d => {
              const done = d.topics.filter(t=>progress[t.id]).length;
              return (
                <div key={d.id} onClick={()=>{setActiveDomain(d);setActiveTopic(d.topics[0]);setView('study');}} style={{
                  background:'#0d0d1a',border:`1px solid ${d.color}22`,borderLeft:`3px solid ${d.color}`,
                  borderRadius:8,padding:20,cursor:'pointer',transition:'all 0.2s',
                  ':hover':{background:'#111128'}
                }}
                onMouseEnter={e=>e.currentTarget.style.background='#111128'}
                onMouseLeave={e=>e.currentTarget.style.background='#0d0d1a'}
                >
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                    <span style={{background:`${d.color}22`,color:d.color,padding:'2px 8px',borderRadius:3,fontSize:11,fontWeight:700}}>{d.code}</span>
                    <span style={{color:d.color,fontWeight:700,fontSize:20}}>{d.weight}%</span>
                  </div>
                  <div style={{color:'#ccc',fontSize:13,fontWeight:600,marginBottom:12,lineHeight:1.4}}>{d.title}</div>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    <div style={{flex:1,height:4,background:'#1a1a2e',borderRadius:2}}>
                      <div style={{width:`${(done/d.topics.length)*100}%`,height:'100%',background:d.color,borderRadius:2,transition:'width 0.3s'}} />
                    </div>
                    <span style={{color:'#555',fontSize:11}}>{done}/{d.topics.length}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick tips */}
          <div style={{background:'#0d0d1a',border:'1px solid #1a1a3e',borderRadius:8,padding:24}}>
            <h3 style={{color:'#00d4ff',margin:'0 0 16px',fontSize:13,letterSpacing:2}}>⚡ EXAM STRATEGY</h3>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:16}}>
              {[
                {t:'Time Budget',d:'~7 min/question. Flag hard ones, come back. Troubleshooting (30%) = highest ROI.'},
                {t:'kubectl Shortcuts',d:'Set alias k=kubectl, export do=--dry-run=client -o yaml, export now=--force --grace-period=0'},
                {t:'Docs Are Open',d:'kubernetes.io/docs is allowed. Bookmark: kubectl cheat sheet, API reference, concepts.'},
                {t:'YAML Generation',d:"Don't hand-write YAML. Use kubectl create/run with --dry-run=client -o yaml > file.yaml then edit."},
                {t:'Namespace Always',d:'Almost every task specifies a namespace. Don\'t forget -n <ns> or you\'ll work in the wrong place.'},
                {t:'Verify Your Work',d:'After each task: kubectl get/describe to confirm the resource exists and is in desired state.'}
              ].map((tip,i) => (
                <div key={i} style={{borderLeft:'2px solid #1a1a3e',paddingLeft:12}}>
                  <div style={{color:'#00ff9f',fontSize:11,fontWeight:700,marginBottom:4}}>{tip.t}</div>
                  <div style={{color:'#666',fontSize:12,lineHeight:1.6}}>{tip.d}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{marginTop:20,display:'flex',gap:12}}>
            <button onClick={()=>{setActiveDomain(DOMAINS[0]);setActiveTopic(DOMAINS[0].topics[0]);setView('study');}} style={{
              background:'#00ff9f',color:'#000',border:'none',padding:'10px 24px',
              borderRadius:6,cursor:'pointer',fontWeight:700,fontSize:13,fontFamily:'monospace'
            }}>START STUDYING →</button>
            <button onClick={()=>{setView('exam');startExam();}} style={{
              background:'transparent',color:'#ff3860',border:'1px solid #ff3860',padding:'10px 24px',
              borderRadius:6,cursor:'pointer',fontWeight:700,fontSize:13,fontFamily:'monospace'
            }}>MOCK EXAM →</button>
          </div>
        </div>
      )}

      {/* Study View */}
      {view === 'study' && activeDomain && activeTopic && (
        <div style={{display:'flex',flex:1,overflow:'hidden',height:'calc(100vh - 57px)'}}>
          {/* Sidebar */}
          <div style={{width:260,background:'#0a0a0f',borderRight:'1px solid #1a1a3e',overflowY:'auto',flexShrink:0}}>
            {DOMAINS.map(d => (
              <div key={d.id}>
                <div style={{
                  padding:'10px 16px',fontSize:10,color:d.color,fontWeight:700,letterSpacing:2,
                  background:'#0d0d1a',borderBottom:'1px solid #111',
                  display:'flex',justifyContent:'space-between',alignItems:'center'
                }}>
                  <span>{d.code}: {d.title.split('&')[0]}</span>
                  <span style={{background:`${d.color}22`,padding:'1px 6px',borderRadius:2}}>{d.weight}%</span>
                </div>
                {d.topics.map(t => (
                  <div key={t.id} onClick={()=>{setActiveDomain(d);setActiveTopic(t);setActiveTab('content');setExpandedQ(null);}} style={{
                    padding:'10px 20px',fontSize:12,cursor:'pointer',
                    background:activeTopic.id===t.id?'#111128':'transparent',
                    color:activeTopic.id===t.id?'#fff':'#555',
                    borderLeft:activeTopic.id===t.id?`2px solid ${d.color}`:'2px solid transparent',
                    display:'flex',justifyContent:'space-between',alignItems:'center',
                    borderBottom:'1px solid #0d0d1a'
                  }}>
                    <span>{t.title}</span>
                    {progress[t.id] && <span style={{color:'#00ff9f',fontSize:10}}>✓</span>}
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Main content */}
          <div style={{flex:1,overflowY:'auto',padding:28}}>
            <div style={{maxWidth:860,margin:'0 auto'}}>
              {/* Topic header */}
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:24}}>
                <div>
                  <div style={{color:activeDomain.color,fontSize:11,letterSpacing:2,marginBottom:6}}>
                    {activeDomain.code} · {activeDomain.weight}% OF EXAM
                  </div>
                  <h2 style={{color:'#fff',margin:0,fontSize:20}}>{activeTopic.title}</h2>
                </div>
                <button onClick={()=>markDone(activeTopic.id)} style={{
                  background:progress[activeTopic.id]?'#00ff9f22':'transparent',
                  color:progress[activeTopic.id]?'#00ff9f':'#555',
                  border:`1px solid ${progress[activeTopic.id]?'#00ff9f':'#333'}`,
                  padding:'6px 14px',borderRadius:4,cursor:'pointer',fontSize:11,fontFamily:'monospace'
                }}>
                  {progress[activeTopic.id]?'✓ COMPLETED':'MARK DONE'}
                </button>
              </div>

              {/* Tabs */}
              <div style={{display:'flex',gap:0,borderBottom:'1px solid #1a1a2e',marginBottom:24}}>
                {['content','labs','questions'].map(tab => (
                  <button key={tab} onClick={()=>{setActiveTab(tab);setExpandedQ(null);}} style={{
                    background:'transparent',border:'none',
                    borderBottom:`2px solid ${activeTab===tab?activeDomain.color:'transparent'}`,
                    color:activeTab===tab?'#fff':'#444',
                    padding:'8px 20px',cursor:'pointer',fontSize:12,fontFamily:'monospace',
                    textTransform:'uppercase',letterSpacing:1
                  }}>{tab}</button>
                ))}
              </div>

              {/* Content Tab */}
              {activeTab === 'content' && (
                <div style={{lineHeight:1.8}}>
                  {activeTopic.content.split('```').map((block, i) => {
                    if (i % 2 === 1) {
                      const lines = block.split('\n');
                      const lang = lines[0];
                      const code = lines.slice(1).join('\n');
                      return (
                        <pre key={i} style={{
                          background:'#070710',border:'1px solid #1a1a3e',borderRadius:6,
                          padding:16,overflow:'auto',fontSize:12,color:'#a8ff78',
                          margin:'12px 0',lineHeight:1.6,
                          borderLeft:`3px solid ${activeDomain.color}`
                        }}><code>{code}</code></pre>
                      );
                    }
                    return <div key={i}>{renderMarkdown(block)}</div>;
                  })}
                </div>
              )}

              {/* Labs Tab */}
              {activeTab === 'labs' && (
                <div>
                  <div style={{color:'#555',fontSize:12,marginBottom:20}}>
                    Hands-on tasks for this topic. Run these in your cluster (minikube, kind, or kubeadm lab).
                  </div>
                  {activeTopic.labs.map((lab, i) => (
                    <div key={i} style={{
                      background:'#0d0d1a',border:'1px solid #1a1a3e',
                      borderLeft:`3px solid ${activeDomain.color}`,
                      borderRadius:6,padding:16,marginBottom:12
                    }}>
                      <div style={{color:'#555',fontSize:10,marginBottom:8}}>LAB {i+1}</div>
                      <div style={{fontSize:13,color:'#ccc',lineHeight:1.6}}
                        dangerouslySetInnerHTML={{__html:lab.replace(/`(.*?)`/g, `<code style="background:#0a0a0f;color:#00ff9f;padding:2px 8px;border-radius:3px;font-family:monospace;font-size:12px">$1</code>`)}}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Questions Tab */}
              {activeTab === 'questions' && (
                <div>
                  <div style={{color:'#555',fontSize:12,marginBottom:20}}>
                    Click each question to reveal the answer.
                  </div>
                  {activeTopic.questions.map((q, i) => (
                    <div key={i} style={{
                      background:'#0d0d1a',border:`1px solid ${expandedQ===i?activeDomain.color+'44':'#1a1a2e'}`,
                      borderRadius:6,marginBottom:12,overflow:'hidden'
                    }}>
                      <div onClick={()=>setExpandedQ(expandedQ===i?null:i)} style={{
                        padding:16,cursor:'pointer',display:'flex',justifyContent:'space-between',alignItems:'center'
                      }}>
                        <span style={{color:'#ccc',fontSize:13}}><span style={{color:activeDomain.color,marginRight:10}}>Q{i+1}.</span>{q.q}</span>
                        <span style={{color:'#555',fontSize:12}}>{expandedQ===i?'▲':'▼'}</span>
                      </div>
                      {expandedQ === i && (
                        <div style={{padding:'0 16px 16px',borderTop:'1px solid #1a1a2e'}}>
                          <div style={{color:'#555',fontSize:10,marginTop:12,marginBottom:6}}>ANSWER</div>
                          <div style={{color:'#00ff9f',fontSize:13,lineHeight:1.7}}
                            dangerouslySetInnerHTML={{__html:q.a.replace(/`(.*?)`/g, '<code style="background:#0a0a0f;color:#a8ff78;padding:2px 6px;border-radius:3px">$1</code>')}}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Navigation */}
              <div style={{display:'flex',justifyContent:'space-between',marginTop:32,paddingTop:16,borderTop:'1px solid #111'}}>
                {(() => {
                  const allTopics = DOMAINS.flatMap(d => d.topics.map(t => ({...t, domain: d})));
                  const idx = allTopics.findIndex(t => t.id === activeTopic.id);
                  const prev = allTopics[idx-1];
                  const next = allTopics[idx+1];
                  return <>
                    {prev ? <button onClick={()=>{setActiveDomain(prev.domain);setActiveTopic(prev);setActiveTab('content');}} style={{background:'transparent',color:'#444',border:'1px solid #222',padding:'6px 16px',borderRadius:4,cursor:'pointer',fontSize:11,fontFamily:'monospace'}}>← {prev.title}</button> : <div/>}
                    {next ? <button onClick={()=>{markDone(activeTopic.id);setActiveDomain(next.domain);setActiveTopic(next);setActiveTab('content');}} style={{background:activeDomain.color,color:'#000',border:'none',padding:'6px 16px',borderRadius:4,cursor:'pointer',fontSize:11,fontFamily:'monospace',fontWeight:700}}>{next.title} →</button> : <div/>}
                  </>;
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Exam View */}
      {view === 'exam' && (
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:32}}>
          {!examMode && !examDone && (
            <div style={{maxWidth:600,textAlign:'center'}}>
              <div style={{color:'#ff3860',fontSize:48,marginBottom:16}}>⚠</div>
              <h2 style={{color:'#fff',fontSize:24,marginBottom:12}}>Mock CKA Exam</h2>
              <p style={{color:'#666',fontSize:13,marginBottom:8}}>{MOCK_EXAM.length} questions · Performance-based scenarios</p>
              <p style={{color:'#555',fontSize:12,marginBottom:28}}>These are scenario descriptions — in the real exam you'd execute them in a live cluster. Here, read the question, think through your solution, then check the answer.</p>
              <button onClick={startExam} style={{
                background:'#ff3860',color:'#fff',border:'none',padding:'12px 32px',
                borderRadius:6,cursor:'pointer',fontSize:14,fontWeight:700,fontFamily:'monospace'
              }}>BEGIN EXAM</button>
            </div>
          )}

          {examMode && !examDone && (() => {
            const q = MOCK_EXAM[examQ];
            const d = DOMAINS.find(x => x.code === q.domain);
            return (
              <div style={{maxWidth:720,width:'100%'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:20}}>
                  <span style={{color:'#555',fontSize:11}}>QUESTION {examQ+1} OF {MOCK_EXAM.length}</span>
                  <span style={{color:diffColor[q.difficulty],fontSize:11,fontWeight:700}}>{q.difficulty} · ~{q.time}min</span>
                </div>
                <div style={{
                  background:'#0d0d1a',border:`1px solid ${d?.color}33`,
                  borderLeft:`4px solid ${d?.color}`,borderRadius:8,padding:24,marginBottom:20
                }}>
                  <div style={{color:d?.color,fontSize:10,letterSpacing:2,marginBottom:12}}>
                    {d?.title?.toUpperCase()}
                  </div>
                  <p style={{color:'#e0e0e0',fontSize:15,lineHeight:1.7,margin:0}}>{q.q}</p>
                </div>

                {!showHint && !showAnswer && (
                  <div style={{display:'flex',gap:12}}>
                    <button onClick={()=>setShowHint(true)} style={{
                      background:'transparent',color:'#ffaa00',border:'1px solid #ffaa00',
                      padding:'8px 20px',borderRadius:4,cursor:'pointer',fontSize:12,fontFamily:'monospace'
                    }}>💡 HINT</button>
                    <button onClick={()=>setShowAnswer(true)} style={{
                      background:'transparent',color:'#00d4ff',border:'1px solid #00d4ff',
                      padding:'8px 20px',borderRadius:4,cursor:'pointer',fontSize:12,fontFamily:'monospace'
                    }}>SHOW ANSWER</button>
                  </div>
                )}

                {showHint && !showAnswer && (
                  <div style={{background:'#111108',border:'1px solid #ffaa0033',borderRadius:6,padding:16,marginBottom:12}}>
                    <div style={{color:'#ffaa00',fontSize:11,marginBottom:6}}>HINT</div>
                    <div style={{color:'#ccc',fontSize:13}} dangerouslySetInnerHTML={{__html:q.hint.replace(/`(.*?)`/g,'<code style="background:#0a0a0f;color:#a8ff78;padding:2px 6px;border-radius:3px">$1</code>')}} />
                    <button onClick={()=>setShowAnswer(true)} style={{
                      marginTop:12,background:'transparent',color:'#00d4ff',border:'1px solid #00d4ff',
                      padding:'6px 16px',borderRadius:4,cursor:'pointer',fontSize:11,fontFamily:'monospace'
                    }}>SHOW ANSWER</button>
                  </div>
                )}

                {showAnswer && (
                  <div>
                    <div style={{background:'#070f07',border:'1px solid #00ff9f33',borderRadius:6,padding:16,marginBottom:16}}>
                      <div style={{color:'#00ff9f',fontSize:11,marginBottom:6}}>SOLUTION</div>
                      <div style={{color:'#ccc',fontSize:13,lineHeight:1.7}} dangerouslySetInnerHTML={{__html:q.answer.replace(/`(.*?)`/g,'<code style="background:#0a0a0f;color:#a8ff78;padding:2px 6px;border-radius:3px;font-family:monospace">$1</code>')}} />
                    </div>
                    <div style={{display:'flex',gap:12}}>
                      <button onClick={()=>nextExamQ(true)} style={{
                        background:'#00ff9f22',color:'#00ff9f',border:'1px solid #00ff9f',
                        padding:'8px 24px',borderRadius:4,cursor:'pointer',fontSize:12,fontFamily:'monospace',fontWeight:700
                      }}>✓ GOT IT</button>
                      <button onClick={()=>nextExamQ(false)} style={{
                        background:'#ff386022',color:'#ff3860',border:'1px solid #ff3860',
                        padding:'8px 24px',borderRadius:4,cursor:'pointer',fontSize:12,fontFamily:'monospace',fontWeight:700
                      }}>✗ MISSED IT</button>
                    </div>
                  </div>
                )}

                <div style={{marginTop:24,display:'flex',gap:4}}>
                  {MOCK_EXAM.map((_,i) => (
                    <div key={i} style={{
                      width:28,height:4,borderRadius:2,
                      background:i<examQ?'#00ff9f':i===examQ?'#fff':'#1a1a2e'
                    }} />
                  ))}
                </div>
              </div>
            );
          })()}

          {examDone && (
            <div style={{textAlign:'center',maxWidth:500}}>
              <div style={{fontSize:64,marginBottom:16}}>{examScore >= 6 ? '🎯' : '📚'}</div>
              <h2 style={{color:'#fff',fontSize:28,marginBottom:8}}>
                {examScore}/{MOCK_EXAM.length} Correct
              </h2>
              <div style={{
                color:examScore>=6?'#00ff9f':'#ffaa00',
                fontSize:16,marginBottom:8
              }}>
                {examScore >= 7 ? 'Excellent! You\'re exam-ready.' : examScore >= 5 ? 'Good progress. Focus on missed areas.' : 'Keep studying — you\'ll get there!'}
              </div>
              <div style={{color:'#555',fontSize:12,marginBottom:24}}>
                Real exam: 66% pass rate = ~11/17 questions
              </div>
              <div style={{display:'flex',gap:12,justifyContent:'center'}}>
                <button onClick={startExam} style={{
                  background:'#ff3860',color:'#fff',border:'none',padding:'10px 24px',
                  borderRadius:6,cursor:'pointer',fontSize:13,fontFamily:'monospace',fontWeight:700
                }}>RETRY EXAM</button>
                <button onClick={()=>setView('dashboard')} style={{
                  background:'transparent',color:'#00ff9f',border:'1px solid #00ff9f',padding:'10px 24px',
                  borderRadius:6,cursor:'pointer',fontSize:13,fontFamily:'monospace'
                }}>BACK TO STUDY</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
