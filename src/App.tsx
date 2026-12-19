import { useEffect, useState, type FormEvent } from "react";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Heart,
  LogOut,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import {
  cartKey,
  categories,
  filterProducts,
  getCatalog,
  money,
  variantStock,
  type Product,
} from "./lib/catalog";
import { StoreProvider } from "./lib/store";
import { useStore } from "./lib/store-context";

const client = new QueryClient();
const categoryUrl = (name: string) => `/?category=${encodeURIComponent(name)}`;
function ScrollReset() {
  const location = useLocation();
  useEffect(() => {
    if (location.pathname === "/" && location.search)
      document.getElementById("catalog")?.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [location.pathname, location.search]);
  return null;
}
function Header() {
  const { profile, cart, wishlist, backend } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState(
    new URLSearchParams(location.search).get("q") || "",
  );
  function submit(e: FormEvent) {
    e.preventDefault();
    navigate(search.trim() ? `/?q=${encodeURIComponent(search.trim())}` : "/");
  }
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <>
      <div className="demo-bar">
        {backend === "supabase"
          ? "A little Meesho magic. Your favourites, connected."
          : "A little Meesho magic, built locally."}{" "}
        <span>Sample store · No real orders</span>
      </div>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="logo" aria-label="Meesho home">
            meesho
          </Link>
          <form className="search-box" onSubmit={submit} role="search">
            <Search size={21} />
            <input
              aria-label="Search products"
              placeholder="Try Saree, Kurti or Search by Product Code"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={16} />
              </button>
            )}
            <button type="submit" className="search-submit">
              Search
            </button>
          </form>
          <div className="header-tagline">
            Find your next
            <br />
            <strong>little favourite.</strong>
          </div>
          <nav className="account-nav" aria-label="Your account">
            <NavLink to="/profile">
              <UserRound size={22} />
              <span>{profile ? profile.name.split(" ")[0] : "Profile"}</span>
            </NavLink>
            <NavLink to="/wishlist">
              <span className="icon-count">
                <Heart size={22} />
                {wishlist.length > 0 && <b>{wishlist.length}</b>}
              </span>
              <span>Wishlist</span>
            </NavLink>
            <NavLink to="/cart">
              <span className="icon-count">
                <ShoppingCart size={22} />
                {count > 0 && <b>{count}</b>}
              </span>
              <span>Cart</span>
            </NavLink>
          </nav>
        </div>
        <nav className="category-nav" aria-label="Shop categories">
          <Link to="/">All products</Link>
          {categories.map((c) => (
            <Link key={c.name} to={categoryUrl(c.name)}>
              {c.name}
            </Link>
          ))}
        </nav>
      </header>
    </>
  );
}
function Footer() {
  return (
    <footer>
      <div>
        <Link to="/" className="logo">
          meesho
        </Link>
        <p>Little finds. Lots to love.</p>
      </div>
      <div>
        <strong>Make yourself at home</strong>
        <Link to="/">Explore products</Link>
        <Link to="/wishlist">Your wishlist</Link>
        <Link to="/profile">Your profile</Link>
      </div>
      <div className="footer-note">
        <strong>A local shopping experience</strong>
        <p>
          Independent demo inspired by Meesho. Sample catalog, prices, ratings
          and stock are for demonstration. No payments or orders are processed.
        </p>
      </div>
    </footer>
  );
}
function ProductCard({ product: p }: { product: Product }) {
  const { wishlist, toggleWish, pending } = useStore();
  const saved = wishlist.includes(p.id);
  return (
    <article className="product-card">
      <Link className="product-image" to={`/product/${p.id}`}>
        <img
          src={p.images[0]}
          alt={p.name}
          loading="lazy"
          width="360"
          height="420"
        />
        <span className="image-note">
          {p.images.length > 1 ? `+${p.images.length - 1} style` : p.category}
        </span>
      </Link>
      <button
        className={`heart-button ${saved ? "saved" : ""}`}
        aria-label={`${saved ? "Remove" : "Save"} ${p.name}${saved ? " from wishlist" : " to wishlist"}`}
        aria-pressed={saved}
        disabled={pending}
        onClick={() => toggleWish(p.id)}
      >
        <Heart size={19} fill={saved ? "currentColor" : "none"} />
      </button>
      <div className="product-copy">
        <Link to={`/product/${p.id}`} className="product-name">
          {p.name}
        </Link>
        <div className="price">
          {money(p.price)} <span>onwards</span>
        </div>
        <span className="delivery">Free Delivery</span>
        <div className="rating-row">
          <span className="rating">
            {p.rating.toFixed(1)} <Star size={11} fill="currentColor" />
          </span>
          <span>{p.reviews.toLocaleString("en-IN")} Reviews</span>
        </div>
      </div>
    </article>
  );
}
function Hero() {
  return (
    <>
      <section className="hero" aria-label="Discover your next favourite">
        <div className="hero-photo">
          <img
            src="/assets/hero.webp"
            alt="Fashion inspiration in sunshine yellow"
            fetchPriority="high"
          />
        </div>
        <div className="hero-copy">
          <h1>
            Smart shopping.
            <br />
            <span>Little joys, every day.</span>
          </h1>
          <p>
            Fresh styles. Everyday essentials.
            <br />
            So much to love, for so much less.
          </p>
          <a href="#catalog" className="button hero-button">
            Shop now <ArrowRight size={20} />
          </a>
        </div>
        <div className="hero-flower" aria-hidden="true">
          <Sparkles size={44} />
        </div>
      </section>
      <div className="benefits">
        <span>
          <Truck size={21} /> Free delivery on sample products
        </span>
        <i />
        <span>
          <ShoppingBag size={21} /> New finds for every day
        </span>
        <i />
        <span>
          <ShieldCheck size={21} /> Shop your style, your way
        </span>
      </div>
      <section className="category-tiles" aria-label="Explore categories">
        {categories.map((c) => (
          <Link to={categoryUrl(c.name)} key={c.name}>
            <img src={c.image} alt="" width="140" height="150" />
            <span>{c.name}</span>
          </Link>
        ))}
      </section>
      <section className="discovery-strip">
        <div>
          <Sparkles size={27} />
          <div>
            <h2>A little style. A lot of savings.</h2>
            <p>Your next favourite is waiting to be found.</p>
          </div>
        </div>
        <div className="discovery-links">
          <Link to="/?max=399">
            Under ₹399 <ArrowRight size={16} />
          </Link>
          <Link to="/?sort=rating">
            Top rated <ArrowRight size={16} />
          </Link>
          <Link to="/?sort=newest">
            Fresh finds <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </>
  );
}
function Catalog() {
  const [params, setParams] = useSearchParams();
  const { products } = useStore();
  const query = params.get("q") || "",
    category = params.get("category") || "",
    sort = params.get("sort") || "recommended";
  const maxPrice = Number(params.get("max") || 3000),
    minRating = Number(params.get("rating") || 0),
    size = params.get("size") || "";
  const [mobileFilters, setMobileFilters] = useState(false);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["catalog"],
    queryFn: getCatalog,
    staleTime: Infinity,
  });
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { preventScrollReset: true });
  }
  const filtered = filterProducts(
    data || [],
    query,
    category,
    Number.isFinite(maxPrice) ? maxPrice : 3000,
    minRating,
    sort,
    size,
  );
  const active = category || params.has("max") || minRating > 0 || size;
  const [pagination, setPagination] = useState({
    key: params.toString(),
    limit: 12,
  });
  const visible = pagination.key === params.toString() ? pagination.limit : 12;
  return (
    <>
      {!params.size && <Hero />}
      <section id="catalog" className="catalog-section">
        <div className="catalog-heading">
          <div>
            <h1>
              {query
                ? `Results for “${query}”`
                : category || "Products For You"}
            </h1>
            <p>
              {isPending
                ? "Finding your favourites…"
                : `${filtered.length} lovely finds, picked for your everyday`}
            </p>
          </div>
          <button
            className="filter-mobile button secondary"
            onClick={() => setMobileFilters(!mobileFilters)}
          >
            <SlidersHorizontal size={16} /> Filters
          </button>
        </div>
        <div className="catalog-layout">
          <aside
            className={`filters ${mobileFilters ? "mobile-open" : ""}`}
            aria-label="Product filters"
          >
            <div className="filter-title">
              <strong>FILTERS</strong>
              {active && (
                <button
                  onClick={() => {
                    const next = new URLSearchParams();
                    if (query) next.set("q", query);
                    setParams(next);
                  }}
                >
                  Clear all
                </button>
              )}
            </div>
            <p className="filter-subtitle">Make it a little more you</p>
            <fieldset>
              <legend>
                Category <ChevronDown size={16} />
              </legend>
              <label className="check-label">
                <input
                  type="radio"
                  name="category"
                  checked={!category}
                  onChange={() => change("category", "")}
                />
                All categories
              </label>
              {categories.map((c) => (
                <label className="check-label" key={c.name}>
                  <input
                    type="radio"
                    name="category"
                    checked={category === c.name}
                    onChange={() => change("category", c.name)}
                  />
                  {c.name}
                  <span>
                    {products.filter((p) => p.category === c.name).length}
                  </span>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>
                Price <ChevronDown size={16} />
              </legend>
              <label htmlFor="price-range" className="range-label">
                Up to {money(maxPrice)}
              </label>
              <input
                id="price-range"
                aria-label="Maximum price"
                type="range"
                min="100"
                max="3000"
                step="1"
                value={maxPrice}
                onChange={(e) => change("max", e.target.value)}
              />
              <div className="range-ends">
                <span>₹100</span>
                <span>₹3,000</span>
              </div>
              <div className="price-presets">
                {[299, 499, 999].map((price) => (
                  <button
                    key={price}
                    className={maxPrice === price ? "selected" : ""}
                    onClick={() => change("max", String(price))}
                  >
                    Under ₹{price}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>
                Customer rating <ChevronDown size={16} />
              </legend>
              {[0, 4, 4.5].map((r) => (
                <label className="check-label" key={r}>
                  <input
                    type="radio"
                    name="rating"
                    checked={minRating === r}
                    onChange={() => change("rating", r ? String(r) : "")}
                  />
                  {r ? `${r} stars & above` : "All ratings"}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>
                Size <ChevronDown size={16} />
              </legend>
              <div className="size-filter">
                {["S", "M", "L", "XL", "XXL", "Free Size"].map((s) => (
                  <button
                    key={s}
                    className={size === s ? "selected" : ""}
                    aria-pressed={size === s}
                    onClick={() => change("size", size === s ? "" : s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="filter-help">
              <Heart size={22} />
              <strong>Found something you love?</strong>
              <p>
                Save it to your wishlist.
                <br />
                Come back whenever you like.
              </p>
              <Link to="/wishlist">
                See your saved finds <ArrowRight size={14} />
              </Link>
            </div>
          </aside>
          <div className="catalog-results">
            <div className="results-toolbar">
              <div className="result-tags">
                {category ? (
                  <button onClick={() => change("category", "")}>
                    {category}
                    <X size={13} />
                  </button>
                ) : (
                  <span>All your favourites, in one place</span>
                )}
                {query && (
                  <button onClick={() => change("q", "")}>
                    “{query}”<X size={13} />
                  </button>
                )}
              </div>
              <label className="sort-control">
                Sort by:{" "}
                <select
                  aria-label="Sort products"
                  value={sort}
                  onChange={(e) => change("sort", e.target.value)}
                >
                  <option value="recommended">Recommended</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                  <option value="rating">Top Rated</option>
                  <option value="newest">Newest First</option>
                </select>
              </label>
            </div>
            {isPending ? (
              <div className="product-grid" aria-busy="true">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="skeleton" />
                ))}
              </div>
            ) : isError ? (
              <div className="empty-state">
                <h2>We couldn't load the products</h2>
                <button className="button" onClick={() => refetch()}>
                  Try again
                </button>
              </div>
            ) : filtered.length ? (
              <>
                <div className="product-grid">
                  {filtered.slice(0, visible).map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
                {visible < filtered.length && (
                  <button
                    className="button secondary load-more"
                    onClick={() =>
                      setPagination({
                        key: params.toString(),
                        limit: visible + 12,
                      })
                    }
                  >
                    Discover more <ChevronDown size={18} />
                  </button>
                )}
              </>
            ) : (
              <Empty
                icon="search"
                title="No finds just yet"
                text="Try another search or loosen a filter. This local demo has a small sample catalog."
                action="Explore all products"
                to="/"
              />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
function Empty({
  icon,
  title,
  text,
  action,
  to,
}: {
  icon: "heart" | "bag" | "search";
  title: string;
  text: string;
  action: string;
  to: string;
}) {
  const Icon = icon === "heart" ? Heart : icon === "bag" ? ShoppingBag : Search;
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon size={42} />
      </div>
      <h2>{title}</h2>
      <p>{text}</p>
      <Link className="button" to={to}>
        {action}
        <ArrowRight size={17} />
      </Link>
    </div>
  );
}
function ProductPage() {
  const { id } = useParams();
  return <ProductDetails key={id} id={id || ""} />;
}
function ProductDetails({ id }: { id: string }) {
  const { products, wishlist, toggleWish, add, pending } = useStore();
  const p = products.find((p) => p.id === id);
  const [size, setSize] = useState(""),
    [color, setColor] = useState(p?.colors[0] || "Original"),
    [photo, setPhoto] = useState(0),
    [error, setError] = useState("");
  if (!p)
    return (
      <Empty
        icon="search"
        title="This find isn't here"
        text="The product link may be incorrect. Explore the catalog for something you'll love."
        action="Back to shopping"
        to="/"
      />
    );
  function addToCart() {
    if (!size) {
      setError("Please select a size before adding to cart.");
      document.getElementById("sizes")?.focus();
      return;
    }
    add({ productId: p!.id, size, color, quantity: 1 });
    setError("");
  }
  return (
    <main className="page-width detail-page">
      <div className="breadcrumbs">
        <Link to="/">Home</Link>
        <ChevronRight size={13} />
        <Link to={categoryUrl(p.category)}>{p.category}</Link>
        <ChevronRight size={13} />
        <span>{p.name}</span>
      </div>
      <div className="detail-grid">
        <section className="gallery" aria-label="Product images">
          <div className="thumbnails">
            {p.images.map((src, i) => (
              <button
                key={src}
                className={photo === i ? "selected" : ""}
                aria-label={`View product image ${i + 1}`}
                aria-pressed={photo === i}
                onClick={() => setPhoto(i)}
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
          <div className="gallery-main">
            <img src={p.images[photo]} alt={p.name} />
            <button
              className={`heart-button ${wishlist.includes(p.id) ? "saved" : ""}`}
              aria-label="Save product to wishlist"
              aria-pressed={wishlist.includes(p.id)}
              disabled={pending}
              onClick={() => toggleWish(p.id)}
            >
              <Heart fill={wishlist.includes(p.id) ? "currentColor" : "none"} />
            </button>
          </div>
        </section>
        <section className="detail-info">
          <span className="detail-category">{p.category}</span>
          <h1>{p.name}</h1>
          <div className="price detail-price">
            {money(p.price)}
            <span>inclusive of all taxes</span>
          </div>
          <div className="rating-row">
            <span className="rating">
              {p.rating.toFixed(1)}
              <Star size={12} fill="currentColor" />
            </span>
            <span>{p.reviews.toLocaleString("en-IN")} sample reviews</span>
          </div>
          <span className="delivery">Free Delivery</span>
          <hr />
          <div id="sizes" tabIndex={-1}>
            {p.colors.length > 1 && (
              <>
                <h2>Colour / style</h2>
                <div className="size-options">
                  {p.colors.map((c) => (
                    <button
                      key={c}
                      className={color === c ? "selected" : ""}
                      aria-pressed={color === c}
                      onClick={() => {
                        setColor(c);
                        setSize("");
                      }}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </>
            )}
            <h2>Select Size</h2>
            <div className="size-options">
              {p.sizes.map((s) => (
                <button
                  className={size === s ? "selected" : ""}
                  key={s}
                  disabled={p.variants && variantStock(p, s, color) === 0}
                  aria-pressed={size === s}
                  onClick={() => {
                    setSize(s);
                    setError("");
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <p className="stock-note">
            <Check size={15} /> {p.stock ? "In stock" : "Out of stock"}
          </p>
          <div className="detail-actions">
            <button
              className="button"
              disabled={
                pending ||
                p.stock === 0 ||
                (!!size && variantStock(p, size, color) === 0)
              }
              onClick={addToCart}
            >
              <ShoppingCart size={19} />
              Add to Cart
            </button>
            <Link className="button secondary" to="/cart">
              View Cart <ArrowRight size={18} />
            </Link>
          </div>
          <div className="details-box">
            <h2>Product Details</h2>
            <p>{p.description}</p>
            <dl>
              <div>
                <dt>Material / specification</dt>
                <dd>{p.material}</dd>
              </div>
              <div>
                <dt>Colour / style</dt>
                <dd>As shown in the main image</dd>
              </div>
              <div>
                <dt>Product code</dt>
                <dd>{p.id}</dd>
              </div>
              <div>
                <dt>Available sizes</dt>
                <dd>{p.sizes.join(", ")}</dd>
              </div>
            </dl>
          </div>
          <div className="demo-note">
            <ShieldCheck size={19} />
            <p>
              You're exploring a local demo. Sizes and stock are illustrative.
              No orders or payments are processed.
            </p>
          </div>
        </section>
      </div>
      <section className="related">
        <h2>A few more you might love</h2>
        <div className="product-grid">
          {products
            .filter((item) => item.category === p.category && item.id !== p.id)
            .slice(0, 4)
            .map((item) => (
              <ProductCard product={item} key={item.id} />
            ))}
        </div>
      </section>
    </main>
  );
}
function WishlistPage() {
  const { wishlist, profile, products } = useStore(),
    saved = products.filter((p) => wishlist.includes(p.id));
  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            Your wishlist <Heart size={27} />
          </h1>
          <p>
            {saved.length} saved {saved.length === 1 ? "find" : "finds"} · A
            little collection of things you love.
          </p>
        </div>
        <Link to="/" className="text-link">
          Keep exploring <ArrowRight size={16} />
        </Link>
      </div>
      {!profile && saved.length > 0 && (
        <div className="inline-note">
          Your favourites are saved in this browser.{" "}
          <Link to="/auth?next=/wishlist">
            Create an account to keep them together.
          </Link>
        </div>
      )}
      {saved.length ? (
        <div className="product-grid wishlist-grid">
          {saved.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <Empty
          icon="heart"
          title="Make room for your favourites"
          text="See something you like? Tap the heart on any product to save it here."
          action="Find something to love"
          to="/"
        />
      )}
    </main>
  );
}
function CartPage() {
  const {
    cart,
    updateQuantity,
    remove,
    saveForLater,
    profile,
    products,
    pending,
  } = useStore();
  const rows = cart
      .map((item) => ({
        item,
        p: products.find((p) => p.id === item.productId),
      }))
      .filter((row) => row.p),
    total = rows.reduce(
      (sum, { item, p }) => sum + p!.price * item.quantity,
      0,
    );
  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            Your shopping cart <ShoppingBag size={27} />
          </h1>
          <p>
            {cart.reduce((s, i) => s + i.quantity, 0)} items · All your good
            finds, together.
          </p>
        </div>
        <Link to="/" className="text-link">
          <ArrowLeft size={16} />
          Continue shopping
        </Link>
      </div>
      {rows.length ? (
        <div className="cart-layout">
          <div>
            {!profile && (
              <div className="inline-note">
                <Link to="/auth?next=/cart">Log in or sign up</Link> to merge
                this cart with your account.
              </div>
            )}
            {rows.map(({ item, p }) => (
              <article className="cart-row" key={cartKey(item)}>
                <Link to={`/product/${p!.id}`}>
                  <img src={p!.images[0]} alt={p!.name} />
                </Link>
                <div className="cart-row-info">
                  <Link to={`/product/${p!.id}`}>
                    <h2>{p!.name}</h2>
                  </Link>
                  <p>
                    Size: <strong>{item.size}</strong> · Colour:{" "}
                    {item.color === "Original" ? "As shown" : item.color}
                  </p>
                  <div className="price">{money(p!.price)}</div>
                  <span className="delivery">Free Delivery</span>
                  <div className="cart-controls">
                    <div className="quantity">
                      <button
                        aria-label={`Decrease quantity of ${p!.name}`}
                        disabled={pending || item.quantity <= 1}
                        onClick={() =>
                          updateQuantity(cartKey(item), item.quantity - 1)
                        }
                      >
                        <Minus size={15} />
                      </button>
                      <span aria-label="Quantity">{item.quantity}</span>
                      <button
                        aria-label={`Increase quantity of ${p!.name}`}
                        disabled={
                          pending ||
                          item.quantity >=
                            Math.min(
                              12,
                              variantStock(p!, item.size, item.color),
                            )
                        }
                        onClick={() =>
                          updateQuantity(cartKey(item), item.quantity + 1)
                        }
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                    <button
                      className="text-link"
                      disabled={pending}
                      onClick={() => saveForLater(cartKey(item))}
                    >
                      <Heart size={15} />
                      Save for later
                    </button>
                    <button
                      className="remove-button"
                      aria-label={`Remove ${p!.name} from cart`}
                      disabled={pending}
                      onClick={() => remove(cartKey(item))}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <aside className="cart-summary">
            <h2>Price Details</h2>
            <div>
              <span>Product total</span>
              <span>{money(total)}</span>
            </div>
            <div>
              <span>Delivery</span>
              <strong className="green">FREE</strong>
            </div>
            <div className="summary-total">
              <strong>Total amount</strong>
              <strong>{money(total)}</strong>
            </div>
            <div className="summary-note">
              <ShieldCheck size={20} />
              <p>
                This is a demo cart. Checkout and payments are outside this
                build.
              </p>
            </div>
            <Link className="button" to="/">
              Find more favourites
              <ArrowRight size={17} />
            </Link>
          </aside>
        </div>
      ) : (
        <Empty
          icon="bag"
          title="Good finds belong here"
          text="Your cart is waiting for something lovely. Explore the collection to get started."
          action="Start shopping"
          to="/"
        />
      )}
    </main>
  );
}
function AuthPage() {
  const { profile, signup, login, backend } = useStore(),
    [params] = useSearchParams(),
    [mode, setMode] = useState<"login" | "signup">("login"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirmation, setConfirmation] = useState(false),
    navigate = useNavigate();
  const destination = params.get("next") || "/profile",
    next =
      destination.startsWith("/") && !destination.startsWith("//")
        ? destination
        : "/profile";
  useEffect(() => {
    if (profile) navigate(next, { replace: true });
  }, [profile, navigate, next]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const values = new FormData(e.currentTarget);
    try {
      if (mode === "signup") {
        const result = await signup(
          String(values.get("name")),
          String(values.get("email")),
          String(values.get("password")),
        );
        if (result === "confirmation-required") {
          setConfirmation(true);
          return;
        }
      } else
        await login(
          String(values.get("email")),
          String(values.get("password")),
        );
      navigate(next, { replace: true });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-visual">
        <div className="logo">meesho</div>
        <h1>
          A world of little
          <br />
          favourites.
        </h1>
        <p>
          Save your finds. Keep your cart.
          <br />
          Make this space a little more you.
        </p>
        <div className="auth-photos">
          {categories.slice(0, 3).map((c) => (
            <img src={c.image} alt="" key={c.name} />
          ))}
        </div>
      </section>
      <section className="auth-form-wrap">
        <Link className="text-link" to="/">
          <ArrowLeft size={16} />
          Back to shopping
        </Link>
        <h1>
          {mode === "login"
            ? "Lovely to see you again."
            : "Make yourself at home."}
        </h1>
        <p>
          {backend === "supabase"
            ? mode === "login"
              ? "Log in to your account."
              : "Create your account."
            : mode === "login"
              ? "Log in to your local demo account."
              : "Create your local demo account."}
        </p>
        <div className="auth-tabs">
          <button
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setConfirmation(false);
              setError("");
            }}
          >
            Log in
          </button>
          <button
            className={mode === "signup" ? "active" : ""}
            onClick={() => {
              setMode("signup");
              setConfirmation(false);
              setError("");
            }}
          >
            Sign up
          </button>
        </div>
        {confirmation && (
          <div className="inline-note" role="status">
            Check your email for a confirmation link, then return here to log
            in. If you already have an account, use Log in.
          </div>
        )}
        <form onSubmit={submit} key={mode}>
          {mode === "signup" && (
            <label>
              Full name
              <input
                name="name"
                placeholder="Your name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={70}
              />
            </label>
          )}
          <label>
            Email address
            <input
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
              maxLength={160}
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              placeholder={
                mode === "signup" ? "At least 8 characters" : "Your password"
              }
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              required
              minLength={mode === "signup" ? 8 : 1}
              maxLength={128}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Log in"
                : backend === "supabase"
                  ? "Create account"
                  : "Create demo account"}
            <ArrowRight size={18} />
          </button>
        </form>
        <div className="demo-note">
          <ShieldCheck size={20} />
          <p>
            <strong>
              {backend === "supabase"
                ? "Your account, securely connected"
                : "Local demo mode"}
            </strong>
            <br />
            {backend === "supabase"
              ? "Your profile, cart and wishlist are saved to your account. Confirm your email if asked."
              : "Accounts are stored only in this browser. Use a test password."}
          </p>
        </div>
      </section>
    </main>
  );
}
function ProfilePage() {
  const { profile, saveProfile, logout, cart, wishlist, backend, pending } =
      useStore(),
    navigate = useNavigate(),
    [error, setError] = useState("");
  if (!profile)
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Your own little corner"
          text="Log in or create an account to manage your profile, cart and saved finds."
          action="Log in / Sign up"
          to="/auth"
        />
      </main>
    );
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      phone = String(data.get("phone")).trim();
    if (String(data.get("name")).trim().length < 2) {
      setError("Enter a name with at least 2 characters.");
      return;
    }
    if (phone && !/^[+\d\s()-]{7,20}$/.test(phone)) {
      setError("Enter a valid phone number, or leave it empty.");
      return;
    }
    setError("");
    saveProfile({
      name: String(data.get("name")).trim(),
      phone,
      city: String(data.get("city")).trim(),
    });
  }
  return (
    <main className="page-width profile-page">
      <div className="page-heading">
        <div>
          <h1>Hello, {profile.name.split(" ")[0]}.</h1>
          <p>A little space that's all yours.</p>
        </div>
        <button
          className="text-link"
          disabled={pending}
          onClick={async () => {
            await logout();
            navigate("/");
          }}
        >
          <LogOut size={17} />
          Log out
        </button>
      </div>
      <div className="profile-layout">
        <aside>
          <div className="avatar">{profile.name.charAt(0).toUpperCase()}</div>
          <h2>{profile.name}</h2>
          <p>{profile.email}</p>
          <Link to="/cart">
            <ShoppingCart size={18} />
            Your cart <span>{cart.reduce((s, i) => s + i.quantity, 0)}</span>
          </Link>
          <Link to="/wishlist">
            <Heart size={18} />
            Your wishlist <span>{wishlist.length}</span>
          </Link>
          <div className="demo-note">
            {backend === "supabase"
              ? "Connected account"
              : "Local demo account"}
          </div>
        </aside>
        <form className="profile-form" onSubmit={save}>
          <h2>Personal details</h2>
          <p>Keep your profile up to date.</p>
          <label>
            Full name
            <input
              name="name"
              defaultValue={profile.name}
              required
              minLength={2}
              maxLength={70}
              autoComplete="name"
            />
          </label>
          <label>
            Email address
            <input value={profile.email} readOnly type="email" />
            <small>Your sign-in email is managed by your account.</small>
          </label>
          <div className="form-row">
            <label>
              Phone number
              <input
                name="phone"
                type="tel"
                defaultValue={profile.phone}
                placeholder="Optional"
                autoComplete="tel"
                maxLength={20}
              />
            </label>
            <label>
              City
              <input
                name="city"
                defaultValue={profile.city}
                placeholder="Optional"
                autoComplete="address-level2"
                maxLength={80}
              />
            </label>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button" disabled={pending}>
            Save changes <Check size={17} />
          </button>
        </form>
      </div>
    </main>
  );
}
function Shell() {
  const { notice, storageError, loading, error, reload, clearError } =
      useStore(),
    location = useLocation();
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header key={location.search} />
      {storageError && (
        <div className="inline-note" role="alert">
          Browser storage is unavailable. Changes will last only until you
          refresh.
        </div>
      )}
      {error && (
        <div className="inline-note" role="alert">
          {error}{" "}
          <button className="text-link" onClick={reload}>
            Retry
          </button>{" "}
          <button className="text-link" onClick={clearError}>
            Dismiss
          </button>
        </div>
      )}
      <div id="main-content" tabIndex={-1}>
        {loading ? (
          <div className="empty-state" role="status">
            Loading your shop…
          </div>
        ) : (
          <Routes>
            <Route path="/" element={<Catalog />} />
            <Route path="/product/:id" element={<ProductPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/callback" element={<AuthPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route
              path="*"
              element={
                <Empty
                  icon="search"
                  title="Let's find your way back"
                  text="This page doesn't exist. Your next favourite is still out there."
                  action="Back to home"
                  to="/"
                />
              }
            />
          </Routes>
        )}
      </div>
      <Footer />
      <div
        className={`toast ${notice ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {notice && (
          <>
            <Check size={18} />
            {notice}
            {notice === "Added to your cart" && (
              <Link to="/cart">View cart</Link>
            )}
          </>
        )}
      </div>
      <ScrollReset />
    </>
  );
}
export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <StoreProvider>
          <Shell />
        </StoreProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
