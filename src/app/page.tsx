"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpFromLine,
  Bell,
  BellRing,
  Boxes,
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  CircleUserRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { FormEvent } from "react";
import { firebaseApp, firebaseAuth, firestore, firebaseConfigured } from "@/lib/firebase";

type Role = "admin" | "operator";
type Section = "overview" | "inventory" | "movements" | "alerts";
type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  supplier: string;
  stock: number;
  minStock: number;
  price: number;
};
type Movement = {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: "entrada" | "salida" | "merma";
  quantity: number;
  actorName: string;
  note: string;
  createdAt: number;
};
type UserProfile = {
  uid: string;
  email: string;
  displayName: string;
  orgId: string;
  organizationName: string;
  role: Role;
};
type ModalState =
  | { kind: "product"; product?: Product }
  | { kind: "movement"; product: Product }
  | null;

const STORAGE_KEY = "stockwise-demo-v1";
const seedProducts: Product[] = [
  { id: "p1", name: "Guantes de nitrilo · M", sku: "INS-2048", category: "Insumos", supplier: "MedSupply Co.", stock: 148, minStock: 40, price: 12.5 },
  { id: "p2", name: "Aceite sintético 5W-30", sku: "LUB-1023", category: "Lubricantes", supplier: "AutoPartes Norte", stock: 8, minStock: 15, price: 24.9 },
  { id: "p3", name: "Jeringa estéril 10 ml", sku: "MED-3105", category: "Insumos", supplier: "MedSupply Co.", stock: 12, minStock: 30, price: 0.85 },
  { id: "p4", name: "Filtro de aire universal", sku: "REP-0088", category: "Repuestos", supplier: "Taller Central", stock: 34, minStock: 10, price: 18.75 },
  { id: "p5", name: "Alcohol isopropílico 1 L", sku: "QUI-4412", category: "Químicos", supplier: "Lab & Care", stock: 6, minStock: 12, price: 9.4 },
  { id: "p6", name: "Mascarilla quirúrgica x50", sku: "INS-2091", category: "Insumos", supplier: "MedSupply Co.", stock: 86, minStock: 25, price: 7.2 },
  { id: "p7", name: "Pastillas de freno delanteras", sku: "REP-0162", category: "Repuestos", supplier: "AutoPartes Norte", stock: 3, minStock: 8, price: 42 },
];
const seedMovements: Movement[] = [
  { id: "m1", productId: "p1", productName: "Guantes de nitrilo · M", sku: "INS-2048", type: "entrada", quantity: 50, actorName: "María López", note: "Compra semanal", createdAt: Date.now() - 1000 * 60 * 32 },
  { id: "m2", productId: "p2", productName: "Aceite sintético 5W-30", sku: "LUB-1023", type: "salida", quantity: 4, actorName: "Carlos Ruiz", note: "Orden de trabajo #1042", createdAt: Date.now() - 1000 * 60 * 105 },
  { id: "m3", productId: "p4", productName: "Filtro de aire universal", sku: "REP-0088", type: "salida", quantity: 2, actorName: "María López", note: "Consumo interno", createdAt: Date.now() - 1000 * 60 * 260 },
  { id: "m4", productId: "p6", productName: "Mascarilla quirúrgica x50", sku: "INS-2091", type: "entrada", quantity: 24, actorName: "Carlos Ruiz", note: "Reposición de stock", createdAt: Date.now() - 1000 * 60 * 60 * 6 },
];
const navItems: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Resumen", icon: LayoutDashboard },
  { id: "inventory", label: "Inventario", icon: Package },
  { id: "movements", label: "Movimientos", icon: ArrowLeftRight },
  { id: "alerts", label: "Alertas", icon: Bell },
];
const categoryColors: Record<string, string> = {
  Insumos: "blue",
  Lubricantes: "orange",
  Repuestos: "violet",
  Químicos: "green",
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function relativeDate(timestamp: number, now: number | null) {
  if (now === null) return "Reciente";
  const minutes = Math.max(1, Math.floor((now - timestamp) / 60_000));
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  return `Hace ${Math.floor(hours / 24)} d`;
}

function AuthScreen({
  onAuthenticated,
}: {
  onAuthenticated: (profile: UserProfile) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      if (!firebaseAuth || !firestore) {
        throw new Error("Firebase no está configurado. Revisa las variables de entorno.");
      }

      if (mode === "login") {
        const credential = await signInWithEmailAndPassword(firebaseAuth, email, password);
        const profileSnapshot = await getDoc(doc(firestore, "users", credential.user.uid));
        if (!profileSnapshot.exists()) {
          await signOut(firebaseAuth);
          throw new Error("La cuenta no está asociada a una empresa. Contacta a tu administrador.");
        }
        const profile = profileSnapshot.data();
        onAuthenticated({
          uid: credential.user.uid,
          email: credential.user.email ?? email,
          displayName: profile.displayName ?? email,
          orgId: profile.orgId,
          organizationName: profile.organizationName ?? "Mi empresa",
          role: profile.role,
        });
      } else {
        const credential = await createUserWithEmailAndPassword(firebaseAuth, email, password);
        const orgId = crypto.randomUUID();
        const batch = writeBatch(firestore);
        batch.set(doc(firestore, "organizations", orgId), {
          name: company,
          ownerUid: credential.user.uid,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(firestore, "users", credential.user.uid), {
          orgId,
          organizationName: company,
          displayName: name,
          email,
          role: "admin",
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        onAuthenticated({
          uid: credential.user.uid,
          email,
          displayName: name,
          orgId,
          organizationName: company,
          role: "admin",
        });
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "No se pudo completar la operación.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark auth-brand"><Boxes size={23} strokeWidth={2.4} /></div>
        <p className="eyebrow">STOCKWISE · INVENTARIO INTELIGENTE</p>
        <h1>{mode === "login" ? "Qué bueno verte" : "Tu negocio, bajo control"}</h1>
        <p className="auth-copy">
          {mode === "login"
            ? "Inicia sesión para continuar con tu inventario."
            : "Crea tu espacio de trabajo y empieza a cuidar tu stock."}
        </p>
        <form onSubmit={submit} className="auth-form">
          {mode === "register" && (
            <>
              <label>Tu nombre<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="María López" /></label>
              <label>Nombre de la empresa<input required value={company} onChange={(event) => setCompany(event.target.value)} placeholder="Clínica del Sur" /></label>
            </>
          )}
          <label>Correo electrónico<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="tu@empresa.com" /></label>
          <label>Contraseña<input required type="password" minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo 6 caracteres" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" disabled={busy}>
            {busy ? "Un momento..." : mode === "login" ? "Iniciar sesión" : "Crear empresa"}
            {!busy && <ArrowRight size={16} />}
          </button>
        </form>
        <p className="auth-switch">
          {mode === "login" ? "¿Primera vez en Stockwise?" : "¿Ya tienes una cuenta?"}{" "}
          <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
            {mode === "login" ? "Crea tu espacio" : "Inicia sesión"}
          </button>
        </p>
        <div className="auth-security"><Shield size={15} /> Tus datos están protegidos y aislados por empresa.</div>
      </section>
    </main>
  );
}

function ProductModal({
  modal,
  onClose,
  onSave,
  onMovement,
}: {
  modal: ModalState;
  onClose: () => void;
  onSave: (product: Omit<Product, "id">, id?: string) => Promise<void>;
  onMovement: (quantity: number, note: string, direction: Movement["type"]) => Promise<void>;
}) {
  const initialProduct = modal?.kind === "product" ? modal.product : undefined;
  const [name, setName] = useState(initialProduct?.name ?? "");
  const [sku, setSku] = useState(initialProduct?.sku ?? "");
  const [category, setCategory] = useState(initialProduct?.category ?? "Insumos");
  const [supplier, setSupplier] = useState(initialProduct?.supplier ?? "");
  const [stock, setStock] = useState(String(initialProduct?.stock ?? 0));
  const [minStock, setMinStock] = useState(String(initialProduct?.minStock ?? 5));
  const [price, setPrice] = useState(String(initialProduct?.price ?? 0));
  const [quantity, setQuantity] = useState("1");
  const [direction, setDirection] = useState<Movement["type"]>("entrada");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!modal) return null;
  const currentModal = modal;

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const parsedStock = Number(stock);
    const parsedMinStock = Number(minStock);
    const parsedPrice = Number(price);
    if (!name.trim() || !sku.trim() || !Number.isInteger(parsedStock) || parsedStock < 0 || !Number.isInteger(parsedMinStock) || parsedMinStock < 0 || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError("Revisa el nombre, SKU y los valores numéricos antes de guardar.");
      return;
    }
    setBusy(true);
    try {
      await onSave({
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        category,
        supplier: supplier.trim() || "Sin proveedor",
        stock: parsedStock,
        minStock: parsedMinStock,
        price: parsedPrice,
      }, currentModal.kind === "product" ? currentModal.product?.id : undefined);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar el producto.");
    } finally {
      setBusy(false);
    }
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const parsedQuantity = Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setError("Ingresa una cantidad entera mayor a cero.");
      return;
    }
    if (currentModal.kind === "movement" && direction !== "entrada" && parsedQuantity > currentModal.product.stock) {
      setError("No hay suficiente stock para registrar esa salida.");
      return;
    }
    setBusy(true);
    try {
      await onMovement(parsedQuantity, note.trim(), direction);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo registrar el movimiento.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div>
            <p className="eyebrow">{modal.kind === "movement" ? "CONTROL DE STOCK" : "CATÁLOGO"}</p>
            <h2 id="modal-title">
              {modal.kind === "movement" ? "Registrar movimiento" : modal.product ? "Editar producto" : "Nuevo producto"}
            </h2>
          </div>
          <button className="icon-button" aria-label="Cerrar" onClick={onClose}><X size={19} /></button>
        </div>
        {modal.kind === "movement" ? (
          <form onSubmit={submitMovement} className="modal-form">
            {currentModal.kind === "movement" && <div className="movement-product"><div className="product-avatar">{currentModal.product.name.slice(0, 1)}</div><div><strong>{currentModal.product.name}</strong><span>{currentModal.product.sku} · Stock actual: {currentModal.product.stock}</span></div></div>}
            <div className="field-label">Tipo de movimiento</div>
            <div className="direction-options">
              <button type="button" className={direction === "entrada" ? "direction-option selected incoming" : "direction-option"} onClick={() => setDirection("entrada")}><ArrowDownToLine size={17} /> Entrada</button>
              <button type="button" className={direction === "salida" ? "direction-option selected outgoing" : "direction-option"} onClick={() => setDirection("salida")}><ArrowUpFromLine size={17} /> Salida</button>
              <button type="button" className={direction === "merma" ? "direction-option selected waste" : "direction-option"} onClick={() => setDirection("merma")}><AlertTriangle size={16} /> Merma</button>
            </div>
            <label>Cantidad<input type="number" min="1" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
            <label>Nota <span className="optional">(opcional)</span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ej. Orden de trabajo #1042" /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button><button disabled={busy} className="button button-primary">{busy ? "Guardando..." : "Confirmar movimiento"}</button></div>
          </form>
        ) : (
          <form onSubmit={submitProduct} className="modal-form">
            <div className="form-grid">
              <label className="field-wide">Nombre del producto<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Guantes de nitrilo · M" /></label>
              <label>SKU / Código<input required value={sku} onChange={(event) => setSku(event.target.value)} placeholder="INS-2048" /></label>
              <label>Categoría<select value={category} onChange={(event) => setCategory(event.target.value)}><option>Insumos</option><option>Repuestos</option><option>Lubricantes</option><option>Químicos</option><option>Otros</option></select></label>
              <label>Stock actual<input type="number" min="0" step="1" required value={stock} onChange={(event) => setStock(event.target.value)} /></label>
              <label>Stock mínimo<input type="number" min="0" step="1" required value={minStock} onChange={(event) => setMinStock(event.target.value)} /></label>
              <label>Precio unitario (USD)<input type="number" min="0" step="0.01" required value={price} onChange={(event) => setPrice(event.target.value)} /></label>
              <label>Proveedor<input value={supplier} onChange={(event) => setSupplier(event.target.value)} placeholder="Nombre del proveedor" /></label>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button><button disabled={busy} className="button button-primary">{busy ? "Guardando..." : modal.product ? "Guardar cambios" : "Crear producto"}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}

export default function Home() {
  const [section, setSection] = useState<Section>("overview");
  const [products, setProducts] = useState<Product[]>(seedProducts);
  const [movements, setMovements] = useState<Movement[]>(seedMovements);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todas las categorías");
  const [role, setRole] = useState<Role>("admin");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  const demoMode = !firebaseConfigured;
  const effectiveRole = demoMode ? role : profile?.role ?? "operator";
  const canManageCatalog = effectiveRole === "admin";

  useEffect(() => {
    const timeout = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (demoMode) {
      let savedProducts: Product[] | undefined;
      let savedMovements: Movement[] | undefined;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const state = JSON.parse(saved) as { products?: Product[]; movements?: Movement[] };
          savedProducts = state.products;
          savedMovements = state.movements;
        }
      } catch (error) {
        console.error("No se pudo cargar el inventario guardado en este navegador.", error);
      }
      const timeout = window.setTimeout(() => {
        if (savedProducts) setProducts(savedProducts);
        if (savedMovements) setMovements(savedMovements);
        setAuthChecked(true);
      }, 0);
      return () => window.clearTimeout(timeout);
    }
    const auth = firebaseAuth;
    const db = firestore;
    if (!auth || !db || !firebaseApp) {
      queueMicrotask(() => {
        setAuthError("No se pudo inicializar Firebase. Revisa las variables de entorno.");
        setAuthChecked(true);
      });
      return;
    }
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setProfile(null);
        setAuthChecked(true);
        return;
      }
      try {
        const snapshot = await getDoc(doc(db, "users", user.uid));
        if (!snapshot.exists()) {
          setAuthError("Tu cuenta no tiene un perfil de empresa asociado.");
          setProfile(null);
        } else {
          const data = snapshot.data();
          setProfile({
            uid: user.uid,
            email: user.email ?? "",
            displayName: data.displayName ?? user.email ?? "Usuario",
            orgId: data.orgId,
            organizationName: data.organizationName ?? "Mi empresa",
            role: data.role === "admin" ? "admin" : "operator",
          });
          setAuthError("");
        }
      } catch (error) {
        console.error("No se pudo cargar el perfil de usuario.", error);
        setAuthError("No se pudo cargar tu perfil. Comprueba la conexión y vuelve a intentarlo.");
      } finally {
        setAuthChecked(true);
      }
    });
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ products, movements }));
    }
  }, [demoMode, products, movements]);

  useEffect(() => {
    if (!profile || !firestore) return;
    let previousStocks: Map<string, number> | null = null;
    const productsRef = collection(firestore, "organizations", profile.orgId, "products");
    const unsubscribeProducts = onSnapshot(productsRef, (snapshot) => {
      const nextProducts = snapshot.docs.map((productSnapshot) => ({
        id: productSnapshot.id,
        ...productSnapshot.data(),
      })) as Product[];
      if (previousStocks) {
        const newlyLow = nextProducts.filter((product) => {
          const previous = previousStocks?.get(product.id);
          return previous !== undefined && previous > product.minStock && product.stock <= product.minStock;
        });
        if (newlyLow.length) {
          const message = `${newlyLow[0].name} llegó a su stock mínimo.`;
          setLiveAlerts((current) => [message, ...current].slice(0, 5));
          setToast(message);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("Alerta de inventario", { body: message });
          }
        }
      }
      previousStocks = new Map(nextProducts.map((product) => [product.id, product.stock]));
      setProducts(nextProducts);
    }, (error) => {
      console.error("No se pudo escuchar el inventario en tiempo real.", error);
      setAuthError("No se pudo cargar el inventario. Verifica las reglas de Firestore.");
    });
    const movementsRef = query(
      collection(firestore, "organizations", profile.orgId, "movements"),
      orderBy("createdAt", "desc"),
    );
    const unsubscribeMovements = onSnapshot(movementsRef, (snapshot) => {
      setMovements(snapshot.docs.map((movementSnapshot) => {
        const data = movementSnapshot.data();
        const timestamp = data.createdAt as Timestamp | undefined;
        return {
          id: movementSnapshot.id,
          ...data,
          createdAt: timestamp?.toMillis() ?? Date.now(),
        } as Movement;
      }));
    }, (error) => {
      console.error("No se pudo escuchar los movimientos en tiempo real.", error);
      setAuthError("No se pudieron cargar los movimientos. Verifica las reglas de Firestore.");
    });
    return () => {
      unsubscribeProducts();
      unsubscribeMovements();
    };
  }, [profile]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const lowStockProducts = useMemo(
    () => products.filter((product) => product.stock <= product.minStock),
    [products],
  );
  const inventoryValue = products.reduce((total, product) => total + product.stock * product.price, 0);
  const totalUnits = products.reduce((total, product) => total + product.stock, 0);
  const weeklyActivity = currentTime === null ? [] : Array.from({ length: 7 }, (_, index) => {
    const date = new Date(currentTime);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - 6 + index);
    const dayMovements = movements.filter((movement) => {
      const movementDate = new Date(movement.createdAt);
      return movementDate.getFullYear() === date.getFullYear()
        && movementDate.getMonth() === date.getMonth()
        && movementDate.getDate() === date.getDate();
    });
    return {
      label: new Intl.DateTimeFormat("es-AR", { weekday: "short" }).format(date).replace(".", ""),
      incoming: dayMovements.filter((movement) => movement.type === "entrada").reduce((sum, movement) => sum + movement.quantity, 0),
      outgoing: dayMovements.filter((movement) => movement.type !== "entrada").reduce((sum, movement) => sum + movement.quantity, 0),
    };
  });
  const maxDailyActivity = Math.max(1, ...weeklyActivity.map((day) => day.incoming + day.outgoing));
  const weeklyMovementCount = weeklyActivity.reduce((sum, day) => sum + day.incoming + day.outgoing, 0);
  const today = currentTime === null ? null : new Date(currentTime);
  const categories = ["Todas las categorías", ...Array.from(new Set(products.map((product) => product.category))).sort()];
  const filteredProducts = products.filter((product) => {
    const matchesSearch = `${product.name} ${product.sku} ${product.supplier}`.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (category === "Todas las categorías" || product.category === category);
  });
  const title = {
    overview: "Resumen",
    inventory: "Inventario",
    movements: "Movimientos",
    alerts: "Centro de alertas",
  }[section];

  const notify = useCallback((message: string) => {
    setToast(message);
    setLiveAlerts((current) => [message, ...current].slice(0, 5));
  }, []);

  async function saveProduct(values: Omit<Product, "id">, id?: string) {
    if (!canManageCatalog) throw new Error("Solo los administradores pueden modificar el catálogo.");
    if (demoMode) {
      if (id) {
        setProducts((current) => current.map((product) => product.id === id ? { ...values, id } : product));
        notify("Producto actualizado correctamente.");
      } else {
        setProducts((current) => [{ ...values, id: crypto.randomUUID() }, ...current]);
        notify("Producto agregado al inventario.");
      }
      return;
    }
    if (!firestore || !profile) throw new Error("No hay una sesión activa.");
    const productsRef = collection(firestore, "organizations", profile.orgId, "products");
    if (id) {
      await updateDoc(doc(productsRef, id), { ...values, updatedAt: serverTimestamp() });
      notify("Producto actualizado correctamente.");
    } else {
      await addDoc(productsRef, { ...values, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      notify("Producto agregado al inventario.");
    }
  }

  async function recordMovement(quantity: number, note: string, direction: Movement["type"]) {
    if (!modal || modal.kind !== "movement") return;
    const selectedProduct = modal.product;
    const delta = direction === "entrada" ? quantity : -quantity;
    const nextStock = selectedProduct.stock + delta;
    if (nextStock < 0) throw new Error("La salida supera el stock disponible.");
    const actorName = profile?.displayName ?? (effectiveRole === "admin" ? "María López" : "Carlos Ruiz");
    if (demoMode) {
      setProducts((current) => current.map((product) => product.id === selectedProduct.id ? { ...product, stock: nextStock } : product));
      setMovements((current) => [{
        id: crypto.randomUUID(),
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        sku: selectedProduct.sku,
        type: direction,
        quantity,
        actorName,
        note: note || (direction === "entrada" ? "Entrada de stock" : direction === "merma" ? "Merma registrada" : "Salida de stock"),
        createdAt: Date.now(),
      }, ...current]);
    } else {
      if (!firestore || !profile) throw new Error("No hay una sesión activa.");
      const batch = writeBatch(firestore);
      const productsRef = collection(firestore, "organizations", profile.orgId, "products");
      const movementRef = doc(collection(firestore, "organizations", profile.orgId, "movements"));
      batch.update(doc(productsRef, selectedProduct.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
        lastMovementId: movementRef.id,
      });
      batch.set(movementRef, {
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        sku: selectedProduct.sku,
        type: direction,
        quantity,
        actorUid: profile.uid,
        actorName,
        note: note || (direction === "entrada" ? "Entrada de stock" : direction === "merma" ? "Merma registrada" : "Salida de stock"),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    }
    notify(direction === "entrada" ? "Entrada de stock registrada." : direction === "merma" ? "Merma registrada en el inventario." : "Salida de stock registrada.");
  }

  async function removeProduct(product: Product) {
    if (!canManageCatalog || !window.confirm(`¿Eliminar "${product.name}" del catálogo?`)) return;
    try {
      if (demoMode) {
        setProducts((current) => current.filter((item) => item.id !== product.id));
      } else {
        if (!firestore || !profile) throw new Error("No hay una sesión activa.");
        await deleteDoc(doc(firestore, "organizations", profile.orgId, "products", product.id));
      }
      notify("Producto eliminado.");
    } catch (error) {
      console.error("No se pudo eliminar el producto.", error);
      setAuthError(error instanceof Error ? error.message : "No se pudo eliminar el producto.");
    }
  }

  async function logout() {
    if (demoMode) {
      setRole("admin");
      setSection("overview");
      return;
    }
    if (firebaseAuth) await signOut(firebaseAuth);
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setToast("Este navegador no admite notificaciones.");
      return;
    }
    const permission = await Notification.requestPermission();
    setToast(permission === "granted" ? "Notificaciones activadas." : "El permiso de notificaciones no fue concedido.");
  }

  if (!authChecked) {
    return <main className="loading-screen"><div className="loading-mark"><Boxes size={24} /></div><span>Preparando tu espacio...</span></main>;
  }
  if (!demoMode && !profile) {
    if (authError) {
      return <main className="auth-shell"><section className="auth-card"><div className="brand-mark auth-brand"><Boxes size={23} /></div><h1>No pudimos iniciar</h1><p className="auth-copy">{authError}</p><button className="button button-primary auth-submit" onClick={() => setAuthError("")}>Volver a intentar <ArrowRight size={16} /></button></section></main>;
    }
    return <AuthScreen onAuthenticated={setProfile} />;
  }

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="mobile-scrim" aria-label="Cerrar menú" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark"><Boxes size={21} strokeWidth={2.4} /></div>
          <div><strong>stockwise</strong><span>INVENTARIO INTELIGENTE</span></div>
          <button className="mobile-close icon-button" aria-label="Cerrar menú" onClick={() => setMobileNavOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-avatar"><Building2 size={17} /></div>
          <div className="workspace-copy"><strong>{profile?.organizationName ?? "Clínica del Sur"}</strong><span>Plan {demoMode ? "Starter · Demo" : "Starter"}</span></div>
          <ChevronDown size={15} className="workspace-chevron" />
        </div>
        <p className="nav-section-label">GESTIÓN</p>
        <nav className="side-nav" aria-label="Navegación principal">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => { setSection(id); setMobileNavOpen(false); }} className={`nav-link ${section === id ? "nav-link-active" : ""}`}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {id === "alerts" && lowStockProducts.length > 0 && <span className="nav-count">{lowStockProducts.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><div><strong>¿Necesitas ayuda?</strong><span>Estamos para ayudarte</span></div><ArrowRight size={15} /></div>
          <div className="profile-card">
            <div className="profile-avatar">{(profile?.displayName ?? (effectiveRole === "admin" ? "ML" : "CR")).split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</div>
            <div className="profile-copy"><strong>{profile?.displayName ?? (effectiveRole === "admin" ? "María López" : "Carlos Ruiz")}</strong><span>{effectiveRole === "admin" ? "Administrador" : "Operador"}</span></div>
            <button className="icon-button logout-button" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={logout}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label="Abrir menú" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>{title}</strong></div>
          <div className="topbar-actions">
            {demoMode && <div className="demo-switch"><span className="demo-dot" /> DEMO <span className="demo-divider" /><button onClick={() => setRole(role === "admin" ? "operator" : "admin")} title="Cambiar rol de demostración"><CircleUserRound size={14} />{effectiveRole === "admin" ? "Admin" : "Operador"}<ChevronDown size={13} /></button></div>}
            <button className="top-icon-button notification-button" aria-label="Ver alertas" onClick={() => setSection("alerts")}><Bell size={18} />{lowStockProducts.length > 0 && <span className="notification-dot" />}</button>
            <div className="today-date"><span>HOY</span><strong>{today ? new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric" }).format(today) : "..."}</strong></div>
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div><div className="heading-kicker"><span className="live-pulse" /> {demoMode ? "MODO DE DEMOSTRACIÓN" : "SINCRONIZACIÓN EN TIEMPO REAL"}</div><h1>{section === "overview" ? "Buenos días, " : ""}{section === "overview" && (profile?.displayName.split(" ")[0] ?? (effectiveRole === "admin" ? "María" : "Carlos"))}<span>{section !== "overview" && title}</span>{section === "overview" && <span className="heading-wave">✦</span>}</h1><p>{section === "overview" ? "Esto es lo que pasa con tu inventario hoy." : section === "inventory" ? "Administra productos, existencias y niveles mínimos." : section === "movements" ? "Un registro claro de cada entrada y salida." : "Anticípate a los quiebres y mantén todo bajo control."}</p></div>
            {(section === "overview" || section === "inventory") && canManageCatalog && <button className="button button-primary add-product-button" onClick={() => setModal({ kind: "product" })}><Plus size={17} /> Nuevo producto</button>}
            {(section === "overview" || section === "inventory") && !canManageCatalog && <button className="button button-primary add-product-button" onClick={() => products[0] && setModal({ kind: "movement", product: products[0] })}><Plus size={17} /> Registrar movimiento</button>}
          </section>

          {demoMode && <div className="demo-banner"><Sparkles size={15} /><span>Estás explorando datos de demostración. Los cambios se guardan en este navegador.</span><button onClick={() => setRole(role === "admin" ? "operator" : "admin")}>Probar como {role === "admin" ? "operador" : "admin"} <ArrowRight size={14} /></button></div>}
          {authError && <div className="inline-error" role="alert">{authError}<button aria-label="Cerrar aviso" onClick={() => setAuthError("")}><X size={15} /></button></div>}

          <section className="metrics-grid" aria-label="Indicadores de inventario">
            <article className="metric-card"><div className="metric-top"><span>Productos activos</span><span className="metric-icon metric-icon-blue"><Package size={17} /></span></div><strong className="metric-number">{products.length}</strong><div className="metric-foot"><span className="metric-trend positive"><Check size={13} /> Catálogo</span><span>productos registrados</span></div><div className="metric-sparkline sparkline-blue"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></article>
            <article className="metric-card"><div className="metric-top"><span>Unidades en stock</span><span className="metric-icon metric-icon-purple"><Boxes size={17} /></span></div><strong className="metric-number">{totalUnits.toLocaleString("es-AR")}</strong><div className="metric-foot"><span className="metric-trend positive"><Check size={13} /> Disponibles</span><span>en todas las categorías</span></div><div className="metric-sparkline sparkline-purple"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></article>
            <article className="metric-card"><div className="metric-top"><span>Valor del inventario</span><span className="metric-icon metric-icon-green"><TrendingUp size={17} /></span></div><strong className="metric-number metric-currency">{formatCurrency(inventoryValue)}</strong><div className="metric-foot"><span className="metric-trend positive"><Activity size={13} /> Estimado</span><span>según precio unitario</span></div><div className="metric-sparkline sparkline-green"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></article>
            <article className={`metric-card ${lowStockProducts.length > 0 ? "metric-card-alert" : ""}`}><div className="metric-top"><span>Stock bajo</span><span className="metric-icon metric-icon-orange"><AlertTriangle size={17} /></span></div><strong className="metric-number">{lowStockProducts.length}</strong><div className="metric-foot"><span className={lowStockProducts.length ? "metric-trend warning" : "metric-trend positive"}>{lowStockProducts.length ? <TrendingDown size={13} /> : <Check size={13} />}{lowStockProducts.length ? "Requieren atención" : "Todo en orden"}</span></div><div className="metric-sparkline sparkline-orange"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></article>
          </section>

          {section === "overview" && (
            <section className="overview-grid">
              <article className="panel stock-panel">
                <div className="panel-heading"><div><h2>Actividad de inventario</h2><p>Movimientos de stock durante la semana</p></div><button className="select-button" onClick={() => setSection("movements")}>Esta semana <ChevronDown size={14} /></button></div>
                <div className="chart-summary"><strong>{weeklyMovementCount} <span>unidades</span></strong><span className="chart-compare">últimos 7 días</span></div>
                <div className="chart-wrap"><div className="chart-y-labels"><span>{maxDailyActivity}</span><span>{Math.round(maxDailyActivity * .8)}</span><span>{Math.round(maxDailyActivity * .6)}</span><span>{Math.round(maxDailyActivity * .4)}</span><span>{Math.round(maxDailyActivity * .2)}</span><span>0</span></div><div className="chart-area"><div className="chart-grid"><i /><i /><i /><i /><i /><i /></div><div className="bar-groups">{weeklyActivity.map((day, index) => <div className="bar-group" key={`${day.label}-${index}`}><div className="bars"><span className="bar incoming-bar" style={{ height: `${day.incoming / maxDailyActivity * 88}%` }} /><span className="bar outgoing-bar" style={{ height: `${day.outgoing / maxDailyActivity * 88}%` }} /></div><span className="bar-day">{day.label}</span></div>)}</div></div></div>
                <div className="chart-legend"><span><i className="legend-dot incoming-dot" /> Entradas</span><span><i className="legend-dot outgoing-dot" /> Salidas</span></div>
              </article>
              <article className="panel alerts-panel">
                <div className="panel-heading"><div><h2>Necesitan atención <span className="heading-count">{lowStockProducts.length}</span></h2><p>Productos por debajo del mínimo</p></div><button className="text-link" onClick={() => setSection("alerts")}>Ver todas <ArrowRight size={14} /></button></div>
                <div className="attention-list">
                  {lowStockProducts.slice(0, 4).map((product) => <div className="attention-item" key={product.id}><div className="attention-symbol"><AlertTriangle size={16} /></div><div className="attention-copy"><strong>{product.name}</strong><span>{product.sku}</span></div><div className="attention-stock"><strong>{product.stock}</strong><span>Mín. {product.minStock}</span></div></div>)}
                  {lowStockProducts.length === 0 && <div className="empty-state compact-empty"><div className="empty-icon"><Check size={20} /></div><strong>Todo está en orden</strong><span>No hay productos por debajo del mínimo.</span></div>}
                </div>
                {lowStockProducts.length > 0 && <button className="alert-footer-link" onClick={() => setSection("alerts")}>Revisar alertas <ArrowRight size={14} /></button>}
              </article>
            </section>
          )}

          {(section === "overview" || section === "inventory") && <section className="panel inventory-panel">
            <div className="panel-heading inventory-heading"><div><h2>{section === "overview" ? "Inventario reciente" : "Todos los productos"} <span className="subtle-count">{filteredProducts.length}</span></h2><p>{section === "overview" ? "Consulta rápida de tus productos" : "Gestiona productos y niveles de stock"}</p></div>{section === "overview" && <button className="text-link" onClick={() => setSection("inventory")}>Ver inventario completo <ArrowRight size={14} /></button>}</div>
            <div className="table-toolbar"><div className="search-box"><Search size={16} /><input aria-label="Buscar productos" placeholder="Buscar producto, SKU o proveedor..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></div><div className="toolbar-actions"><label className="filter-select"><SlidersHorizontal size={15} /><select aria-label="Filtrar por categoría" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label><button className="export-button" onClick={() => { const rows = ["Nombre,SKU,Categoría,Stock,Stock mínimo,Precio,Proveedor", ...filteredProducts.map((product) => [product.name, product.sku, product.category, product.stock, product.minStock, product.price, product.supplier].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))]; const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" })); link.download = "stockwise-inventario.csv"; link.click(); URL.revokeObjectURL(link.href); }}><ArrowDownToLine size={15} /><span>Exportar</span></button></div></div>
            <div className="table-scroll"><table className="inventory-table"><thead><tr><th>PRODUCTO</th><th>CATEGORÍA</th><th>STOCK DISPONIBLE</th><th>PRECIO</th><th>PROVEEDOR</th><th><span className="sr-only">Acciones</span></th></tr></thead><tbody>
              {(section === "overview" ? filteredProducts.slice(0, 5) : filteredProducts).map((product) => <tr key={product.id}><td><div className="product-cell"><div className={`product-avatar avatar-${categoryColors[product.category] ?? "gray"}`}>{product.name.slice(0, 1)}</div><div className="product-details"><strong>{product.name}</strong><span>{product.sku}</span></div></div></td><td><span className={`category-pill category-${categoryColors[product.category] ?? "gray"}`}><i />{product.category}</span></td><td><div className="stock-cell"><strong className={product.stock <= product.minStock ? "stock-low" : ""}>{product.stock} <span>unid.</span></strong><div className="stock-progress"><i className={product.stock <= product.minStock ? "progress-low" : ""} style={{ width: `${Math.min(100, Math.max(8, (product.stock / Math.max(product.minStock * 3, 1)) * 100))}%` }} /></div><span className="stock-min">Mín. {product.minStock}</span></div></td><td className="price-cell">{formatCurrency(product.price)}</td><td className="supplier-cell">{product.supplier}</td><td><div className="row-actions"><button className="row-action" title="Registrar movimiento" aria-label={`Registrar movimiento de ${product.name}`} onClick={() => setModal({ kind: "movement", product })}><ArrowLeftRight size={15} /></button>{canManageCatalog && <><button className="row-action" title="Editar producto" aria-label={`Editar ${product.name}`} onClick={() => setModal({ kind: "product", product })}><Pencil size={15} /></button><button className="row-action row-action-delete" title="Eliminar producto" aria-label={`Eliminar ${product.name}`} onClick={() => removeProduct(product)}><Trash2 size={15} /></button></>}</div></td></tr>)}
              {filteredProducts.length === 0 && <tr><td colSpan={6}><div className="empty-state table-empty"><div className="empty-icon"><Search size={19} /></div><strong>No encontramos productos</strong><span>Prueba con otro término o categoría.</span></div></td></tr>}
            </tbody></table></div>
            <div className="table-footer"><span>Mostrando <strong>{Math.min(section === "overview" ? 5 : filteredProducts.length, filteredProducts.length)}</strong> de <strong>{filteredProducts.length}</strong> productos</span><div className="pagination"><button disabled aria-label="Página anterior">‹</button><button className="page-current">1</button><button disabled aria-label="Página siguiente">›</button></div></div>
          </section>}

          {section === "movements" && <section className="panel activity-panel"><div className="panel-heading inventory-heading"><div><h2>Historial de movimientos <span className="subtle-count">{movements.length}</span></h2><p>Entradas y salidas registradas en tu empresa</p></div><button className="button button-outline" onClick={() => { if (products[0]) setModal({ kind: "movement", product: products[0] }); }}><Plus size={16} /> Registrar movimiento</button></div><MovementList movements={movements} now={currentTime} /></section>}

          {section === "alerts" && <section className="panel full-alerts-panel"><div className="panel-heading inventory-heading"><div><h2>Alertas de stock <span className="subtle-count">{lowStockProducts.length}</span></h2><p>Los productos se alertan automáticamente al alcanzar su mínimo.</p></div><button className="button button-outline" onClick={enableNotifications}><BellRing size={16} /> Activar notificaciones</button></div>{lowStockProducts.length ? <div className="full-alert-list">{lowStockProducts.map((product) => <div className="full-alert-item" key={product.id}><div className="attention-symbol"><AlertTriangle size={17} /></div><div className="full-alert-copy"><strong>{product.name}</strong><span>{product.sku} · {product.category}</span></div><div className="alert-level"><span className="alert-level-label">STOCK ACTUAL</span><strong>{product.stock} <span>unid.</span></strong></div><div className="alert-level alert-level-min"><span className="alert-level-label">MÍNIMO DEFINIDO</span><strong>{product.minStock} <span>unid.</span></strong></div><button className="button button-small" onClick={() => setModal({ kind: "movement", product })}><Plus size={14} /> Reponer</button></div>)}</div> : <div className="empty-state alerts-empty"><div className="empty-icon success-empty"><Check size={22} /></div><strong>Inventario saludable</strong><span>Todos los productos están por encima de su nivel mínimo.</span></div>}{liveAlerts.length > 0 && <div className="recent-notices"><h3>Actividad reciente</h3>{liveAlerts.map((alert, index) => <div className="notice-row" key={`${alert}-${index}`}><Activity size={15} /><span>{alert}</span><span>Ahora</span></div>)}</div>}</section>}

          <footer className="page-footer"><span>© 2026 Stockwise · Menos quiebres, más tranquilidad.</span><span><span className="footer-status" /> Sistema operativo</span></footer>
        </div>
      </main>
      {modal && <ProductModal modal={modal} onClose={() => setModal(null)} onSave={saveProduct} onMovement={recordMovement} />}
      {toast && <div className="toast" role="status"><span><Check size={15} /></span>{toast}<button aria-label="Cerrar aviso" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}

function MovementList({ movements, now }: { movements: Movement[]; now: number | null }) {
  if (!movements.length) return <div className="empty-state activity-empty"><div className="empty-icon"><ArrowLeftRight size={19} /></div><strong>Aún no hay movimientos</strong><span>Los cambios de stock aparecerán aquí.</span></div>;
  return <div className="movement-list">{movements.map((movement) => <div className="movement-row" key={movement.id}><div className={`movement-icon ${movement.type === "entrada" ? "movement-in" : "movement-out"}`}>{movement.type === "entrada" ? <ArrowDownToLine size={17} /> : <ArrowUpFromLine size={17} />}</div><div className="movement-description"><strong>{movement.productName}</strong><span>{movement.sku} · {movement.type === "merma" ? "Merma" : movement.type === "entrada" ? "Entrada" : "Salida"} · {movement.note || "Sin nota"}</span></div><div className={`movement-quantity ${movement.type === "entrada" ? "quantity-in" : "quantity-out"}`}>{movement.type === "entrada" ? "+" : "−"}{movement.quantity} <span>unid.</span></div><div className="movement-actor"><div className="mini-avatar">{movement.actorName.split(" ").map((part) => part[0]).slice(0, 2).join("")}</div><span>{movement.actorName}</span></div><span className="movement-date">{relativeDate(movement.createdAt, now)}</span></div>)}</div>;
}
