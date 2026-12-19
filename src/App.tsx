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
  Copy,
  CreditCard,
  ExternalLink,
  Heart,
  LogOut,
  MapPin,
  Minus,
  Package,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Store as StoreIcon,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  UserRound,
  Wallet,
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
import {
  useStore,
  type AdminCoupon,
  type AdminDashboard,
  type CouponResult,
  type Order,
  type PaymentMethod,
  type PublicResellerShop,
  type ResellerDashboard,
  type Review,
  type SellerDashboard,
  type SellerProduct,
} from "./lib/store-context";
import { isRazorpayEnabled, payWithRazorpay } from "./lib/razorpay";
import { createContext, useContext } from "react";

const ResellerModalContext = createContext<(product: Product) => void>(
  () => {},
);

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
  const {
    profile,
    cart,
    wishlist,
    backend,
    resellerMode,
    toggleResellerMode,
  } = useStore();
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
        <span>
          <Link to="/shop/priya-styles" className="demo-shop-link">
            Preview demo shop: Priya Styles →
          </Link>
        </span>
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
          {!profile?.isAdmin && (
            <button
              type="button"
              className={`reseller-toggle ${resellerMode ? "active" : ""}`}
              aria-pressed={resellerMode}
              onClick={toggleResellerMode}
            >
              <StoreIcon size={16} />
              <span>{resellerMode ? "Reseller ON" : "Reseller Mode"}</span>
            </button>
          )}
          <nav className="account-nav" aria-label="Your account">
            {resellerMode && !profile?.isAdmin && (
              <NavLink to="/reseller">
                <TrendingUp size={22} />
                <span>My Shop</span>
              </NavLink>
            )}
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
        <Link to="/seller">Become a Seller (Supplier Portal)</Link>
        <Link to="/reseller">Reseller dashboard</Link>
        <Link to="/shop/priya-styles">Demo shop: Priya Styles</Link>
        <Link to="/admin">Admin console</Link>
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
  const { wishlist, toggleWish, pending, resellerMode, profile } = useStore();
  const openAddToShop = useContext(ResellerModalContext);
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
        {resellerMode && !profile?.isAdmin && (
          <button
            type="button"
            className="button secondary add-shop-btn"
            onClick={() => openAddToShop(p)}
          >
            <StoreIcon size={14} /> Add to My Shop
          </button>
        )}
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
      <ReviewsSection productId={p.id} />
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
function ReviewsSection({ productId }: { productId: string }) {
  const { profile, getReviews, submitReview, deleteReview } = useStore();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void getReviews(productId)
      .then((rows) => {
        if (active) setReviews(rows);
      })
      .catch(() => {
        if (active) setReviews([]);
      });
    return () => {
      active = false;
    };
  }, [productId, getReviews]);
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await submitReview(productId, { rating, title, comment });
      setTitle("");
      setComment("");
      setReviews(await getReviews(productId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save your review.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function handleDelete(id: string) {
    try {
      await deleteReview(id);
      setReviews(await getReviews(productId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not remove your review.",
      );
    }
  }
  return (
    <section className="reviews-section">
      <div className="panel-head">
        <h2>Customer reviews ({reviews.length})</h2>
      </div>
      {profile ? (
        <form className="panel-card review-form" onSubmit={handleSubmit}>
          <h3>Write a review</h3>
          <div className="star-picker" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className={value <= rating ? "active" : ""}
                aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
                aria-checked={value === rating}
                role="radio"
                onClick={() => setRating(value)}
              >
                <Star size={20} fill={value <= rating ? "currentColor" : "none"} />
              </button>
            ))}
            <span>{rating} / 5</span>
          </div>
          <label>
            Headline (optional)
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Great quality for the price"
              maxLength={100}
            />
          </label>
          <label>
            Your review
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what you liked or how it fits…"
              rows={3}
              required
              minLength={5}
              maxLength={800}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button" disabled={busy}>
            {busy ? "Posting…" : "Post review"}
          </button>
        </form>
      ) : (
        <div className="inline-note">
          <Link to={`/auth?next=/product/${productId}`}>Log in</Link> to share
          a review for this product.
        </div>
      )}
      {reviews.length > 0 ? (
        <div className="reviews-list">
          {reviews.map((review) => (
            <article className="panel-card review-card" key={review.id}>
              <div className="review-head">
                <div>
                  <span className="rating">
                    {review.rating} <Star size={11} fill="currentColor" />
                  </span>
                  <strong>{review.reviewerName}</strong>
                  <span className="muted-meta">
                    {orderDate(review.createdAt)}
                  </span>
                </div>
                {profile?.id === review.userId && (
                  <button
                    type="button"
                    className="remove-button"
                    aria-label="Delete your review"
                    onClick={() => void handleDelete(review.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              {review.title && <h4>{review.title}</h4>}
              <p>{review.comment}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted-meta">No customer reviews yet. Be the first!</p>
      )}
    </section>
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
function useActiveShopPrices() {
  const { activeShopSlug, getPublicResellerShop } = useStore();
  const [shop, setShop] = useState<PublicResellerShop | null>(null);
  useEffect(() => {
    if (!activeShopSlug) return;
    let active = true;
    void getPublicResellerShop(activeShopSlug, false)
      .then((res) => {
        if (active) setShop(res);
      })
      .catch(() => {
        if (active) setShop(null);
      });
    return () => {
      active = false;
    };
  }, [activeShopSlug, getPublicResellerShop]);
  const activeShop = activeShopSlug && shop?.slug === activeShopSlug ? shop : null;
  const priceFor = (product: Product) =>
    activeShop?.products.find((p) => p.id === product.id)?.price ??
    product.price;
  return { activeShop, priceFor };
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
    setActiveShopSlug,
  } = useStore();
  const { activeShop, priceFor } = useActiveShopPrices();
  const rows = cart
      .map((item) => ({
        item,
        p: products.find((p) => p.id === item.productId),
      }))
      .filter((row) => row.p),
    total = rows.reduce(
      (sum, { item, p }) => sum + priceFor(p!) * item.quantity,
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
            {activeShop && (
              <div className="inline-note shop-attribution-note">
                <span>
                  Shopping via <strong>{activeShop.shopName}</strong> (
                  <Link to={`/shop/${activeShop.slug}`}>view shop</Link>)
                </span>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setActiveShopSlug(null)}
                >
                  Clear
                </button>
              </div>
            )}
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
                  <div className="price">{money(priceFor(p!))}</div>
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
                {profile
                  ? "Ready to check out with Cash on Delivery or simulated UPI / Card."
                  : "Log in or sign up at checkout to save your address and track orders."}
              </p>
            </div>
            <Link
              className="button"
              to={profile ? "/checkout" : "/auth?next=/checkout"}
            >
              Proceed to checkout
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
  const { profile, signup, login, requestPasswordReset, backend } = useStore(),
    [params] = useSearchParams(),
    [mode, setMode] = useState<"login" | "signup" | "forgot">("login"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirmation, setConfirmation] = useState(""),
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
    setConfirmation("");
    setBusy(true);
    const values = new FormData(e.currentTarget);
    try {
      if (mode === "forgot") {
        await requestPasswordReset(String(values.get("email")));
        setConfirmation(
          "If an account exists for that email, a password reset link is on its way.",
        );
        return;
      }
      if (mode === "signup") {
        const result = await signup(
          String(values.get("name")),
          String(values.get("email")),
          String(values.get("password")),
        );
        if (result === "confirmation-required") {
          setConfirmation(
            "Check your email for a confirmation link, then return here to log in. If you already have an account, use Log in.",
          );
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
            : mode === "signup"
              ? "Make yourself at home."
              : "Reset your password."}
        </h1>
        <p>
          {mode === "forgot"
            ? "Enter your email to receive a reset link."
            : backend === "supabase"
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
              setConfirmation("");
              setError("");
            }}
          >
            Log in
          </button>
          <button
            className={mode === "signup" ? "active" : ""}
            onClick={() => {
              setMode("signup");
              setConfirmation("");
              setError("");
            }}
          >
            Sign up
          </button>
        </div>
        {confirmation && (
          <div className="inline-note" role="status">
            {confirmation}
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
          {mode !== "forgot" && (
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
          )}
          {mode === "login" && (
            <button
              type="button"
              className="text-link forgot-link"
              onClick={() => {
                setMode("forgot");
                setConfirmation("");
                setError("");
              }}
            >
              Forgot password?
            </button>
          )}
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
                : mode === "forgot"
                  ? "Send reset link"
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
const paymentLabels: Record<PaymentMethod, string> = {
  cod: "Cash on Delivery",
  upi: "UPI (simulated)",
  card: "Card (simulated)",
};
const orderDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
function AddressForm({
  defaultName = "",
  defaultPhone = "",
  defaultCity = "",
  submitLabel = "Save address",
  onCancel,
  onSaved,
}: {
  defaultName?: string;
  defaultPhone?: string;
  defaultCity?: string;
  submitLabel?: string;
  onCancel?: () => void;
  onSaved?: (id: string) => void;
}) {
  const { addAddress } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fullName = String(data.get("fullName") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const line1 = String(data.get("line1") || "").trim();
    const line2 = String(data.get("line2") || "").trim();
    const city = String(data.get("city") || "").trim();
    const state = String(data.get("state") || "").trim();
    const pincode = String(data.get("pincode") || "").trim();
    if (fullName.length < 2) {
      setError("Enter a recipient name with at least 2 characters.");
      return;
    }
    if (!/^[+\d\s()-]{7,20}$/.test(phone)) {
      setError("Enter a valid phone number.");
      return;
    }
    if (!/^\d{6}$/.test(pincode)) {
      setError("Enter a 6-digit PIN code.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const saved = await addAddress({
        fullName,
        phone,
        line1,
        line2,
        city,
        state,
        pincode,
        isDefault: data.get("isDefault") === "on",
      });
      e.currentTarget.reset();
      onSaved?.(saved.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save your address.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="address-form" onSubmit={submit}>
      <div className="form-row">
        <label>
          Full name
          <input
            name="fullName"
            defaultValue={defaultName}
            placeholder="Recipient name"
            required
            minLength={2}
            maxLength={70}
          />
        </label>
        <label>
          Phone number
          <input
            name="phone"
            type="tel"
            defaultValue={defaultPhone}
            placeholder="10-digit mobile number"
            required
            maxLength={20}
          />
        </label>
      </div>
      <label>
        Address line 1
        <input
          name="line1"
          placeholder="House no., building, street"
          required
          minLength={3}
          maxLength={160}
        />
      </label>
      <label>
        Area / Landmark (optional)
        <input
          name="line2"
          placeholder="Colony, apartment, landmark"
          maxLength={160}
        />
      </label>
      <div className="form-row form-row-3">
        <label>
          City
          <input
            name="city"
            defaultValue={defaultCity}
            placeholder="City"
            required
            minLength={2}
            maxLength={80}
          />
        </label>
        <label>
          State
          <input
            name="state"
            placeholder="State"
            required
            minLength={2}
            maxLength={80}
          />
        </label>
        <label>
          PIN code
          <input
            name="pincode"
            inputMode="numeric"
            placeholder="560001"
            required
            pattern="[0-9]{6}"
            maxLength={6}
          />
        </label>
      </div>
      <label className="checkbox-row">
        <input type="checkbox" name="isDefault" />
        <span>Set as default delivery address</span>
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button className="button" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
          <Check size={16} />
        </button>
        {onCancel && (
          <button
            type="button"
            className="button secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
function CheckoutPage() {
  const { profile, cart, products, addresses, validateCoupon, placeOrder } =
    useStore();
  const navigate = useNavigate();
  const defaultId =
    addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || "";
  const [selectedAddress, setSelectedAddress] = useState("");
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("cod");
  const [upiId, setUpiId] = useState("");
  const [cardLast4, setCardLast4] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponResult | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { activeShop, priceFor } = useActiveShopPrices();
  const effectiveAddressId =
    addresses.some((a) => a.id === selectedAddress) ? selectedAddress : defaultId;
  const addingNewAddress = addresses.length === 0 || showNewAddress;
  if (!profile) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Log in to check out"
          text="Sign in or create an account to add your delivery address and place your order."
          action="Log in / Sign up"
          to="/auth?next=/checkout"
        />
      </main>
    );
  }
  const rows = cart
    .map((item) => ({ item, p: products.find((p) => p.id === item.productId) }))
    .filter((row): row is { item: typeof row.item; p: Product } => !!row.p);
  const total = rows.reduce(
    (sum, { item, p }) => sum + priceFor(p) * item.quantity,
    0,
  );
  if (!rows.length) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Your cart is empty"
          text="Add something lovely to your cart before checking out."
          action="Start shopping"
          to="/"
        />
      </main>
    );
  }
  async function submitOrder() {
    setError("");
    const activeAddressId = effectiveAddressId;
    if (!activeAddressId) {
      setError("Save and select a delivery address first.");
      return;
    }
    let paymentRef: string | undefined;
    const useRealRazorpay = isRazorpayEnabled() && method !== "cod";
    if (!useRealRazorpay && method === "upi") {
      if (!upiId.trim() || !upiId.includes("@")) {
        setError("Enter a valid demo UPI ID (for example: name@upi).");
        return;
      }
      paymentRef = `SIM-UPI-${upiId.trim().slice(0, 40)}`;
    }
    if (!useRealRazorpay && method === "card") {
      const digits = cardLast4.replace(/\D/g, "");
      if (digits.length < 4) {
        setError("Enter the last 4 digits of a test card (e.g., 4242).");
        return;
      }
      paymentRef = `SIM-CARD-${digits.slice(-4)}`;
    }
    setBusy(true);
    try {
      const placed = useRealRazorpay
        ? await payWithRazorpay({
            addressId: activeAddressId,
            paymentMethod: method as "upi" | "card",
            couponCode: appliedCoupon?.valid ? appliedCoupon.code : undefined,
            shopSlug: activeShop?.slug || null,
            customerName: profile!.name,
            customerEmail: profile!.email,
            customerPhone: profile!.phone,
          })
        : await placeOrder(
            activeAddressId,
            method,
            paymentRef,
            appliedCoupon?.valid ? appliedCoupon.code : undefined,
          );
      navigate(`/orders/${placed.id}?placed=1`, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not place your order.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function applyCoupon() {
    setCouponBusy(true);
    try {
      const res = await validateCoupon(couponInput, total);
      setAppliedCoupon(res);
    } finally {
      setCouponBusy(false);
    }
  }
  const discount = appliedCoupon?.valid ? appliedCoupon.discount : 0;
  const payable = Math.max(0, total - discount);
  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            Checkout <ShieldCheck size={27} />
          </h1>
          <p>Choose your delivery address and payment method.</p>
        </div>
        <Link to="/cart" className="text-link">
          <ArrowLeft size={16} />
          Back to cart
        </Link>
      </div>
      <div className="cart-layout checkout-layout">
        <div className="checkout-steps">
          <section className="panel-card">
            <div className="panel-head">
              <h2>
                <MapPin size={19} /> 1. Delivery address
              </h2>
              {addresses.length > 0 && !addingNewAddress && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setShowNewAddress(true)}
                >
                  <Plus size={15} /> Add new address
                </button>
              )}
            </div>
            {addresses.length > 0 && (
              <div className="address-grid">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`address-option ${
                      effectiveAddressId === addr.id ? "selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="address"
                      checked={effectiveAddressId === addr.id}
                      onChange={() => {
                        setSelectedAddress(addr.id);
                        setShowNewAddress(false);
                      }}
                    />
                    <div>
                      <strong>
                        {addr.fullName}
                        {addr.isDefault && (
                          <span className="status-pill">Default</span>
                        )}
                      </strong>
                      <p>
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ""}
                      </p>
                      <p>
                        {addr.city}, {addr.state} – {addr.pincode}
                      </p>
                      <p className="muted-meta">Phone: {addr.phone}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}
            {addingNewAddress && (
              <div className="new-address-box">
                <h3>Add a new address</h3>
                <AddressForm
                  defaultName={profile.name}
                  defaultPhone={profile.phone}
                  defaultCity={profile.city}
                  submitLabel="Save & deliver here"
                  onCancel={
                    addresses.length > 0
                      ? () => setShowNewAddress(false)
                      : undefined
                  }
                  onSaved={(id) => {
                    setSelectedAddress(id);
                    setShowNewAddress(false);
                  }}
                />
              </div>
            )}
          </section>
          <section className="panel-card">
            <div className="panel-head">
              <h2>
                <Wallet size={19} /> 2. Payment method
              </h2>
            </div>
            <div className="payment-options">
              <label
                className={`payment-option ${method === "cod" ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={method === "cod"}
                  onChange={() => setMethod("cod")}
                />
                <Truck size={19} />
                <div>
                  <strong>Cash on Delivery</strong>
                  <p>Pay when your order arrives. No online charge.</p>
                </div>
              </label>
              <label
                className={`payment-option ${method === "upi" ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={method === "upi"}
                  onChange={() => setMethod("upi")}
                />
                <Smartphone size={19} />
                <div>
                  <strong>UPI (Simulated test checkout)</strong>
                  <p>Marks the order as paid in demo mode. No money moves.</p>
                </div>
              </label>
              {method === "upi" && (
                <div className="payment-extra">
                  <label>
                    Demo UPI ID
                    <input
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="you@upi"
                      maxLength={40}
                    />
                  </label>
                </div>
              )}
              <label
                className={`payment-option ${method === "card" ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={method === "card"}
                  onChange={() => setMethod("card")}
                />
                <CreditCard size={19} />
                <div>
                  <strong>Credit / Debit Card (Simulated test checkout)</strong>
                  <p>Do not enter real card numbers. Test mode only.</p>
                </div>
              </label>
              {method === "card" && (
                <div className="payment-extra">
                  <label>
                    Last 4 digits (test card)
                    <input
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value)}
                      placeholder="4242"
                      inputMode="numeric"
                      maxLength={4}
                    />
                  </label>
                </div>
              )}
            </div>
          </section>
        </div>
        <aside className="cart-summary">
          <h2>Order Summary</h2>
          <div className="checkout-mini-list">
            {activeShop && (
              <p className="muted-meta">
                Order via <strong>{activeShop.shopName}</strong>
              </p>
            )}
            {rows.map(({ item, p }) => (
              <div className="checkout-mini-row" key={cartKey(item)}>
                <img src={p.images[0]} alt={p.name} />
                <div>
                  <strong>{p.name}</strong>
                  <span>
                    Size {item.size} × {item.quantity}
                  </span>
                </div>
                <span>{money(priceFor(p) * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="coupon-box">
            <div className="coupon-row">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon code (SAVE10)"
                aria-label="Coupon code"
                maxLength={24}
              />
              <button
                type="button"
                className="button secondary"
                disabled={couponBusy || !couponInput.trim()}
                onClick={() => void applyCoupon()}
              >
                {couponBusy ? "…" : "Apply"}
              </button>
            </div>
            {appliedCoupon && (
              <p
                className={
                  appliedCoupon.valid ? "coupon-msg green" : "coupon-msg error"
                }
                role="status"
              >
                {appliedCoupon.message}{" "}
                {appliedCoupon.valid && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput("");
                    }}
                  >
                    Remove
                  </button>
                )}
              </p>
            )}
            <small className="muted-meta">
              Try <code>SAVE10</code>, <code>WELCOME100</code>, or{" "}
              <code>FESTIVE15</code>
            </small>
          </div>
          <div>
            <span>Product total</span>
            <span>{money(total)}</span>
          </div>
          {discount > 0 && (
            <div>
              <span>Coupon ({appliedCoupon?.code})</span>
              <strong className="green">−{money(discount)}</strong>
            </div>
          )}
          <div>
            <span>Delivery</span>
            <strong className="green">FREE</strong>
          </div>
          <div className="summary-total">
            <strong>Total payable</strong>
            <strong>{money(payable)}</strong>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="summary-note">
            <ShieldCheck size={20} />
            <p>
              {method === "cod"
                ? "Cash on Delivery selected. Sample store — no real shipment."
                : "Simulated online payment. No real payment gateway is charged."}
            </p>
          </div>
          <button
            className="button"
            type="button"
            disabled={busy}
            onClick={submitOrder}
          >
            {busy
              ? "Placing order…"
              : method === "cod"
                ? "Place order"
                : `Pay ${money(payable)} & place order`}
            <ArrowRight size={17} />
          </button>
        </aside>
      </div>
    </main>
  );
}
function OrderStatusBadge({ status }: { status: Order["status"] }) {
  const labels: Record<Order["status"], string> = {
    placed: "Placed",
    confirmed: "Confirmed",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return <span className={`order-badge order-${status}`}>{labels[status]}</span>;
}
function OrderTimeline({ status }: { status: Order["status"] }) {
  if (status === "cancelled") {
    return (
      <div className="order-timeline cancelled">
        <strong>This order was cancelled.</strong>
        <span>Any simulated online payment is marked refunded.</span>
      </div>
    );
  }
  const steps: Array<{ key: Order["status"]; label: string }> = [
    { key: "placed", label: "Placed" },
    { key: "confirmed", label: "Confirmed" },
    { key: "shipped", label: "Shipped" },
    { key: "delivered", label: "Delivered" },
  ];
  const currentIdx = steps.findIndex((s) => s.key === status);
  return (
    <ol className="order-timeline" aria-label="Order tracking">
      {steps.map((step, idx) => (
        <li
          key={step.key}
          className={
            idx < currentIdx ? "done" : idx === currentIdx ? "active" : ""
          }
        >
          <span className="timeline-dot">
            {idx <= currentIdx ? <Check size={12} /> : null}
          </span>
          <span>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
function OrdersPage() {
  const { profile, orders } = useStore();
  if (!profile) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Your orders live here"
          text="Log in to view your placed orders, delivery details and status updates."
          action="Log in / Sign up"
          to="/auth?next=/orders"
        />
      </main>
    );
  }
  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            Your orders <Package size={27} />
          </h1>
          <p>
            {orders.length} {orders.length === 1 ? "order" : "orders"} · Track
            or cancel your finds anytime.
          </p>
        </div>
        <Link to="/" className="text-link">
          <ArrowLeft size={16} />
          Continue shopping
        </Link>
      </div>
      {orders.length ? (
        <div className="orders-list">
          {orders.map((order) => (
            <article className="order-card" key={order.id}>
              <div className="order-card-head">
                <div>
                  <strong>{order.orderNumber}</strong>
                  <span>Placed on {orderDate(order.createdAt)}</span>
                </div>
                <OrderStatusBadge status={order.status} />
              </div>
              <div className="order-card-body">
                <div className="order-thumbs">
                  {order.items.slice(0, 4).map((item) => (
                    <img
                      src={item.image}
                      alt={item.productName}
                      key={item.id}
                    />
                  ))}
                  {order.items.length > 4 && (
                    <span className="order-thumb-more">
                      +{order.items.length - 4}
                    </span>
                  )}
                </div>
                <div className="order-meta">
                  <div>
                    <span>Total</span>
                    <strong>{money(order.total)}</strong>
                  </div>
                  <div>
                    <span>Payment</span>
                    <strong>
                      {paymentLabels[order.paymentMethod]} ·{" "}
                      {order.paymentStatus}
                    </strong>
                  </div>
                  <div>
                    <span>Items</span>
                    <strong>
                      {order.items.reduce((sum, i) => sum + i.quantity, 0)}
                    </strong>
                  </div>
                </div>
                <Link
                  className="button secondary"
                  to={`/orders/${order.id}`}
                >
                  View details
                  <ArrowRight size={15} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          icon="bag"
          title="No orders yet"
          text="Once you place an order, it will appear here with all the details."
          action="Start shopping"
          to="/"
        />
      )}
    </main>
  );
}
function OrderDetailPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { profile, orders, cancelOrder } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!profile) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Log in to view this order"
          text="Orders are private to your account."
          action="Log in / Sign up"
          to={`/auth?next=/orders/${id || ""}`}
        />
      </main>
    );
  }
  const order = orders.find((o) => o.id === id);
  if (!order) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="search"
          title="Order not found"
          text="We couldn't find this order in your account."
          action="Back to orders"
          to="/orders"
        />
      </main>
    );
  }
  const justPlaced = params.get("placed") === "1";
  async function handleCancel() {
    setError("");
    setBusy(true);
    try {
      await cancelOrder(order!.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not cancel this order.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="page-width collection-page">
      {justPlaced && (
        <div className="order-success" role="status">
          <Check size={22} />
          <div>
            <strong>Order confirmed!</strong>
            <p>
              Your order <strong>{order.orderNumber}</strong> has been placed.
              {order.paymentMethod === "cod"
                ? " Pay on delivery."
                : " Simulated payment recorded."}
            </p>
          </div>
        </div>
      )}
      <div className="page-heading">
        <div>
          <h1>
            Order {order.orderNumber}{" "}
            <OrderStatusBadge status={order.status} />
          </h1>
          <p>
            Placed on {orderDate(order.createdAt)}
            {order.cancelledAt
              ? ` · Cancelled on ${orderDate(order.cancelledAt)}`
              : ""}
          </p>
        </div>
        <Link to="/orders" className="text-link">
          <ArrowLeft size={16} />
          All orders
        </Link>
      </div>
      <div className="cart-layout">
        <div className="checkout-steps">
          <section className="panel-card">
            <h2>
              <Truck size={18} /> Order tracking
            </h2>
            <OrderTimeline status={order.status} />
          </section>
          <section className="panel-card">
            <h2>Items ({order.items.reduce((s, i) => s + i.quantity, 0)})</h2>
            {order.items.map((item) => (
              <div className="cart-row" key={item.id}>
                <Link to={`/product/${item.productId}`}>
                  <img src={item.image} alt={item.productName} />
                </Link>
                <div className="cart-row-info">
                  <Link to={`/product/${item.productId}`}>
                    <h3>{item.productName}</h3>
                  </Link>
                  <p>
                    Size: <strong>{item.size}</strong> · Colour:{" "}
                    {item.color === "Original" ? "As shown" : item.color} · Qty:{" "}
                    <strong>{item.quantity}</strong>
                  </p>
                  <div className="price">{money(item.lineTotal)}</div>
                </div>
              </div>
            ))}
          </section>
          <section className="panel-card">
            <h2>
              <MapPin size={18} /> Delivery address
            </h2>
            <p className="detail-address">
              <strong>{order.shippingAddress.fullName}</strong>
              <br />
              {order.shippingAddress.line1}
              {order.shippingAddress.line2
                ? `, ${order.shippingAddress.line2}`
                : ""}
              <br />
              {order.shippingAddress.city}, {order.shippingAddress.state} –{" "}
              {order.shippingAddress.pincode}
              <br />
              Phone: {order.shippingAddress.phone}
            </p>
          </section>
        </div>
        <aside className="cart-summary">
          <h2>Order Summary</h2>
          <div>
            <span>Payment method</span>
            <strong>{paymentLabels[order.paymentMethod]}</strong>
          </div>
          <div>
            <span>Payment status</span>
            <strong className={order.paymentStatus === "paid" ? "green" : ""}>
              {order.paymentStatus.toUpperCase()}
            </strong>
          </div>
          {order.paymentRef && (
            <div>
              <span>Reference</span>
              <span>{order.paymentRef}</span>
            </div>
          )}
          <div>
            <span>Product total</span>
            <span>{money(order.subtotal)}</span>
          </div>
          {order.discount > 0 && (
            <div>
              <span>Coupon ({order.couponCode || "Applied"})</span>
              <strong className="green">−{money(order.discount)}</strong>
            </div>
          )}
          <div>
            <span>Delivery</span>
            <strong className="green">
              {order.deliveryFee === 0 ? "FREE" : money(order.deliveryFee)}
            </strong>
          </div>
          <div className="summary-total">
            <strong>Total</strong>
            <strong>{money(order.total)}</strong>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {(order.status === "placed" || order.status === "confirmed") && (
            <button
              className="button secondary"
              type="button"
              disabled={busy}
              onClick={handleCancel}
            >
              {busy ? "Cancelling…" : "Cancel order"}
            </button>
          )}
          <Link className="button" to="/">
            Continue shopping
            <ArrowRight size={17} />
          </Link>
        </aside>
      </div>
    </main>
  );
}
function ProfilePage() {
  const {
      profile,
      saveProfile,
      logout,
      cart,
      wishlist,
      orders,
      addresses,
      deleteAddress,
      setDefaultAddress,
      backend,
      pending,
    } = useStore(),
    navigate = useNavigate(),
    [error, setError] = useState(""),
    [addingAddress, setAddingAddress] = useState(false);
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
          <Link to="/orders">
            <Package size={18} />
            Your orders <span>{orders.length}</span>
          </Link>
          <Link to="/cart">
            <ShoppingCart size={18} />
            Your cart <span>{cart.reduce((s, i) => s + i.quantity, 0)}</span>
          </Link>
          <Link to="/wishlist">
            <Heart size={18} />
            Your wishlist <span>{wishlist.length}</span>
          </Link>
          <Link to="/seller">
            <StoreIcon size={18} />
            Seller portal
          </Link>
          {profile.isAdmin ? (
            <Link to="/admin">
              <ShieldCheck size={18} />
              Admin console
            </Link>
          ) : (
            <Link to="/reseller">
              <TrendingUp size={18} />
              Reseller shop
            </Link>
          )}
          <div className="demo-note">
            {backend === "supabase"
              ? "Connected account"
              : "Local demo account"}
          </div>
        </aside>
        <div className="profile-sections">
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
          <section className="panel-card">
            <div className="panel-head">
              <h2>
                <MapPin size={19} /> Saved addresses
              </h2>
              {!addingAddress && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setAddingAddress(true)}
                >
                  <Plus size={15} /> Add address
                </button>
              )}
            </div>
            {addresses.length ? (
              <div className="address-grid">
                {addresses.map((addr) => (
                  <article className="address-card" key={addr.id}>
                    <div>
                      <strong>
                        {addr.fullName}
                        {addr.isDefault && (
                          <span className="status-pill">Default</span>
                        )}
                      </strong>
                      <p>
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ""}
                      </p>
                      <p>
                        {addr.city}, {addr.state} – {addr.pincode}
                      </p>
                      <p className="muted-meta">Phone: {addr.phone}</p>
                    </div>
                    <div className="address-card-actions">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => void setDefaultAddress(addr.id)}
                        >
                          Set default
                        </button>
                      )}
                      <button
                        type="button"
                        className="remove-button"
                        aria-label={`Remove address for ${addr.fullName}`}
                        onClick={() => void deleteAddress(addr.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              !addingAddress && (
                <p className="muted-meta">
                  No saved addresses yet. Add one for faster checkout.
                </p>
              )
            )}
            {addingAddress && (
              <div className="new-address-box">
                <AddressForm
                  defaultName={profile.name}
                  defaultPhone={profile.phone}
                  defaultCity={profile.city}
                  onCancel={() => setAddingAddress(false)}
                  onSaved={() => setAddingAddress(false)}
                />
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
function ResetPasswordPage() {
  const { updatePassword } = useStore();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await updatePassword(password);
      navigate("/profile", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update your password.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="page-width collection-page">
      <div className="panel-card reset-card">
        <h1>Choose a new password</h1>
        <p className="muted-meta">
          Enter a new password with at least 8 characters.
        </p>
        <form className="address-form" onSubmit={submit}>
          <label>
            New password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button" disabled={busy}>
            {busy ? "Updating…" : "Update password"}
            <Check size={16} />
          </button>
        </form>
      </div>
    </main>
  );
}
function AddToShopModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const { profile, getResellerDashboard, upsertResellerItem } = useStore();
  const [margin, setMargin] = useState(100);
  const [hasShop, setHasShop] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!profile) return;
    let active = true;
    void getResellerDashboard()
      .then((d) => {
        if (!active) return;
        setHasShop(!!d);
        const existing = d?.items.find((i) => i.productId === product.id);
        if (existing) setMargin(existing.margin);
      })
      .catch(() => {
        if (active) setHasShop(false);
      });
    return () => {
      active = false;
    };
  }, [profile, getResellerDashboard, product.id]);
  const customerPrice = product.price + Math.max(0, Number(margin) || 0);
  async function save() {
    setError("");
    setBusy(true);
    try {
      await upsertResellerItem(product.id, Math.max(0, Math.round(margin)));
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add to your shop.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-shop-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-head">
          <h2 id="add-shop-title">
            <StoreIcon size={18} /> Add to My Shop
          </h2>
          <button
            type="button"
            className="remove-button"
            aria-label="Close modal"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div className="modal-product">
          <img src={product.images[0]} alt={product.name} />
          <div>
            <strong>{product.name}</strong>
            <span className="muted-meta">{product.category}</span>
          </div>
        </div>
        {!profile ? (
          <div className="inline-note">
            <Link to="/auth?next=/reseller" onClick={onClose}>
              Log in or sign up
            </Link>{" "}
            to create your reseller shop and earn margins.
          </div>
        ) : hasShop === false ? (
          <div className="inline-note">
            Create your mini-storefront first, then add products in one click.{" "}
            <Link to="/reseller" onClick={onClose}>
              Set up My Shop →
            </Link>
          </div>
        ) : (
          <>
            <div className="margin-calc">
              <div>
                <span>Base price</span>
                <strong>{money(product.price)}</strong>
              </div>
              <span className="calc-op">+</span>
              <label>
                Your margin (₹)
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                />
              </label>
              <span className="calc-op">=</span>
              <div>
                <span>Customer price</span>
                <strong className="green">{money(customerPrice)}</strong>
              </div>
            </div>
            <div className="preset-row">
              {[50, 100, 150, 250].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={margin === preset ? "chip selected" : "chip"}
                  onClick={() => setMargin(preset)}
                >
                  +₹{preset}
                </button>
              ))}
            </div>
            <p className="muted-meta">
              Shoppers on your link see only{" "}
              <strong>{money(customerPrice)}</strong>. Base price and margin
              stay private.
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button"
                disabled={busy || hasShop === null}
                onClick={() => void save()}
              >
                {busy ? "Saving…" : "Save to My Shop"}
                <Check size={16} />
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={onClose}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function ResellerDashboardPage() {
  const {
    profile,
    getResellerDashboard,
    saveResellerShop,
    upsertResellerItem,
    removeResellerItem,
    toast,
  } = useStore();
  const [dashboard, setDashboard] = useState<ResellerDashboard | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [shopName, setShopName] = useState("");
  const [slug, setSlug] = useState("");
  const [bio, setBio] = useState("");
  const [savingShop, setSavingShop] = useState(false);
  const [error, setError] = useState("");
  const [editingMargins, setEditingMargins] = useState<Record<string, number>>(
    {},
  );
  async function refresh() {
    const data = await getResellerDashboard();
    setDashboard(data);
    if (data) {
      setShopName(data.shopName);
      setSlug(data.slug);
      setBio(data.bio);
      const next: Record<string, number> = {};
      for (const item of data.items) next[item.productId] = item.margin;
      setEditingMargins(next);
    }
    setLoaded(true);
  }
  useEffect(() => {
    if (!profile) return;
    let active = true;
    void getResellerDashboard()
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        if (data) {
          setShopName(data.shopName);
          setSlug(data.slug);
          setBio(data.bio);
          const next: Record<string, number> = {};
          for (const item of data.items) next[item.productId] = item.margin;
          setEditingMargins(next);
        }
        setLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load shop.");
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [profile, getResellerDashboard]);
  if (!profile) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Launch your own mini-storefront"
          text="Log in to pick products, add your profit margin, and share a branded shop link on WhatsApp."
          action="Log in / Sign up"
          to="/auth?next=/reseller"
        />
      </main>
    );
  }
  if (profile.isAdmin) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="search"
          title="Reseller shops are disabled for admins"
          text="Admin accounts manage the store catalog, orders, sellers, and users from the Admin Console instead of creating a reseller shop."
          action="Open Admin Console"
          to="/admin"
        />
      </main>
    );
  }
  const shareUrl = dashboard
    ? `${window.location.origin}/shop/${dashboard.slug}`
    : "";
  async function submitShop(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSavingShop(true);
    try {
      await saveResellerShop({ shopName, slug, bio });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save shop.");
    } finally {
      setSavingShop(false);
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast("Shop link copied");
    } catch {
      toast(shareUrl);
    }
  }
  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            Reseller Dashboard <TrendingUp size={27} />
          </h1>
          <p>
            Manage your mini-storefront, margins, and earnings. Base prices and
            margins stay private.
          </p>
        </div>
        <Link to="/shop/priya-styles" className="text-link">
          <ExternalLink size={15} /> Preview demo shop
        </Link>
      </div>
      {!loaded ? (
        <div className="empty-state" role="status">
          Loading your reseller dashboard…
        </div>
      ) : (
        <div className="reseller-layout">
          {dashboard && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <span>Products</span>
                  <strong>{dashboard.items.length}</strong>
                </div>
                <div className="kpi-card">
                  <span>Shop views</span>
                  <strong>{dashboard.views}</strong>
                </div>
                <div className="kpi-card">
                  <span>Orders</span>
                  <strong>{dashboard.ordersCount}</strong>
                </div>
                <div className="kpi-card profit">
                  <span>Total profit</span>
                  <strong>{money(dashboard.totalProfit)}</strong>
                </div>
              </div>
              <section className="panel-card share-bar">
                <div>
                  <strong>Your public shop link</strong>
                  <p className="muted-meta">{shareUrl}</p>
                </div>
                <div className="form-actions">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => void copyLink()}
                  >
                    <Copy size={15} /> Copy Link
                  </button>
                  <a
                    className="button secondary"
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Check out my curated collection at ${dashboard.shopName}: ${shareUrl}`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Share2 size={15} /> Share on WhatsApp
                  </a>
                  <Link className="button" to={`/shop/${dashboard.slug}`}>
                    Open Shop <ExternalLink size={15} />
                  </Link>
                </div>
              </section>
            </>
          )}
          <section className="panel-card">
            <h2>
              <StoreIcon size={19} />{" "}
              {dashboard ? "Shop settings" : "Create your reseller shop"}
            </h2>
            <form className="address-form" onSubmit={submitShop}>
              <div className="form-row">
                <label>
                  Shop name
                  <input
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g., Priya Styles"
                    required
                    minLength={2}
                    maxLength={70}
                  />
                </label>
                <label>
                  Shop link slug
                  <input
                    value={slug}
                    onChange={(e) =>
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]/g, "-"),
                      )
                    }
                    placeholder="priya-styles"
                    required
                    minLength={3}
                    maxLength={50}
                  />
                  <small className="muted-meta">
                    /shop/{slug || "your-shop"}
                  </small>
                </label>
              </div>
              <label>
                Short tagline / bio (optional)
                <input
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Curated ethnic wear and everyday favourites."
                  maxLength={200}
                />
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="button" disabled={savingShop}>
                {savingShop
                  ? "Saving…"
                  : dashboard
                    ? "Update shop"
                    : "Create my shop"}
                <Check size={16} />
              </button>
            </form>
          </section>
          {dashboard && (
            <>
              <section className="panel-card">
                <div className="panel-head">
                  <h2>Shop products ({dashboard.items.length})</h2>
                  <Link to="/" className="text-link">
                    <Plus size={15} /> Browse catalog to add
                  </Link>
                </div>
                {dashboard.items.length ? (
                  <div className="reseller-items">
                    {dashboard.items.map((item) => {
                      const draft =
                        editingMargins[item.productId] ?? item.margin;
                      return (
                        <article className="reseller-item-row" key={item.id}>
                          <img src={item.image} alt={item.productName} />
                          <div className="reseller-item-info">
                            <strong>{item.productName}</strong>
                            <span className="muted-meta">
                              Base: {money(item.basePrice)} · Customer sees:{" "}
                              <strong className="green">
                                {money(item.basePrice + draft)}
                              </strong>
                            </span>
                          </div>
                          <div className="reseller-margin-edit">
                            <label>
                              <span>Margin (₹)</span>
                              <input
                                type="number"
                                min={0}
                                max={50000}
                                value={draft}
                                onChange={(e) =>
                                  setEditingMargins((prev) => ({
                                    ...prev,
                                    [item.productId]: Number(e.target.value),
                                  }))
                                }
                              />
                            </label>
                            <button
                              type="button"
                              className="button secondary"
                              onClick={async () => {
                                await upsertResellerItem(item.productId, draft);
                                await refresh();
                              }}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="remove-button"
                              aria-label={`Remove ${item.productName} from shop`}
                              onClick={async () => {
                                await removeResellerItem(item.productId);
                                await refresh();
                              }}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="muted-meta">
                    Toggle <strong>Reseller Mode</strong> in the header, then
                    click <strong>Add to My Shop</strong> on any product.
                  </p>
                )}
              </section>
              <section className="panel-card">
                <h2>Orders from your shop ({dashboard.orders.length})</h2>
                {dashboard.orders.length ? (
                  <div className="reseller-orders-list">
                    {dashboard.orders.map((ord) => (
                      <div className="reseller-order-row" key={ord.id}>
                        <div>
                          <strong>{ord.orderNumber}</strong>
                          <span className="muted-meta">
                            {" "}
                            · {orderDate(ord.createdAt)}
                          </span>
                        </div>
                        <span
                          className={
                            ord.status === "cancelled"
                              ? "order-badge order-cancelled"
                              : "order-badge order-confirmed"
                          }
                        >
                          {ord.status === "cancelled"
                            ? "Cancelled"
                            : `+${money(ord.profit)} profit`}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted-meta">
                    Share your shop link to start receiving orders and earning
                    margins.
                  </p>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </main>
  );
}
function ResellerShopPage() {
  const { slug = "" } = useParams();
  const { getPublicResellerShop, add, setActiveShopSlug } = useStore();
  const navigate = useNavigate();
  const [shop, setShop] = useState<PublicResellerShop | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    void getPublicResellerShop(slug, true)
      .then((res) => {
        if (active) {
          setShop(res);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setShop(null);
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [slug, getPublicResellerShop]);
  if (!loaded) {
    return (
      <main className="page-width collection-page">
        <div className="empty-state" role="status">
          Loading storefront…
        </div>
      </main>
    );
  }
  if (!shop) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="search"
          title="Shop not found"
          text="This reseller storefront doesn't exist or the link may have changed."
          action="Explore catalog"
          to="/"
        />
      </main>
    );
  }
  return (
    <main className="page-width collection-page">
      <section className="shop-hero">
        <div className="avatar shop-avatar">
          {shop.shopName.charAt(0).toUpperCase()}
        </div>
        <div>
          <div className="shop-hero-title">
            <h1>{shop.shopName}</h1>
            {shop.isDemo && <span className="status-pill">Demo Storefront</span>}
          </div>
          {shop.bio && <p>{shop.bio}</p>}
          <span className="muted-meta">
            {shop.products.length} curated{" "}
            {shop.products.length === 1 ? "pick" : "picks"} · Free Delivery
          </span>
        </div>
      </section>
      {shop.products.length ? (
        <div className="product-grid">
          {shop.products.map((product) => (
            <article className="product-card" key={product.id}>
              <Link className="product-image" to={`/product/${product.id}`}>
                <img
                  src={product.images[0]}
                  alt={product.name}
                  loading="lazy"
                  width="360"
                  height="420"
                />
                <span className="image-note">{product.category}</span>
              </Link>
              <div className="product-copy">
                <Link to={`/product/${product.id}`} className="product-name">
                  {product.name}
                </Link>
                <div className="price">{money(product.price)}</div>
                <span className="delivery">Free Delivery</span>
                <div className="rating-row">
                  <span className="rating">
                    {product.rating.toFixed(1)}{" "}
                    <Star size={11} fill="currentColor" />
                  </span>
                  <span>{product.reviews.toLocaleString("en-IN")} Reviews</span>
                </div>
                <button
                  type="button"
                  className="button add-shop-btn"
                  onClick={() => {
                    const size = product.sizes[0] || "Free Size";
                    const color = product.colors[0] || "Original";
                    setActiveShopSlug(shop.slug);
                    add({ productId: product.id, size, color, quantity: 1 });
                    navigate("/cart");
                  }}
                >
                  <ShoppingCart size={14} /> Add to Cart
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          icon="bag"
          title="No products in this shop yet"
          text="Check back soon for new handpicked finds."
          action="Explore full catalog"
          to="/"
        />
      )}
    </main>
  );
}
function SellerPortalPage() {
  const {
    profile,
    backend,
    getSellerDashboard,
    registerSellerStore,
    uploadSellerImage,
    sellerUpsertProduct,
    sellerDeleteProduct,
    toast,
  } = useStore();
  const [dashboard, setDashboard] = useState<SellerDashboard | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"listings" | "orders" | "store">("listings");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [storeName, setStoreName] = useState("");
  const [slug, setSlug] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [pickupCity, setPickupCity] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [bio, setBio] = useState("");

  const [editingId, setEditingId] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodCategory, setProdCategory] = useState(
    categories[0]?.name || "Ethnic Wear",
  );
  const [prodPrice, setProdPrice] = useState(299);
  const [prodStock, setProdStock] = useState(15);
  const [prodSizes, setProdSizes] = useState("Free Size");
  const [prodMaterial, setProdMaterial] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImage, setProdImage] = useState("/assets/category-0.webp");

  function hydrateStore(data: SellerDashboard | null) {
    setDashboard(data);
    if (data) {
      setStoreName(data.storeName);
      setSlug(data.slug);
      setBusinessPhone(data.businessPhone);
      setPickupCity(data.pickupCity);
      setGstNumber(data.gstNumber);
      setBio(data.bio);
    }
  }
  async function refresh() {
    try {
      const data = await getSellerDashboard();
      hydrateStore(data);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load seller portal.",
      );
    } finally {
      setLoaded(true);
    }
  }
  useEffect(() => {
    if (!profile) return;
    let active = true;
    void getSellerDashboard()
      .then((data) => {
        if (!active) return;
        hydrateStore(data);
        setError("");
        setLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Could not load seller portal.",
        );
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [profile, getSellerDashboard]);

  if (!profile) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Sell your products on Meesho"
          text="Create a supplier account to list your own products, upload photos, track orders, and monitor payouts."
          action="Log in / Sign up"
          to="/auth?next=/seller"
        />
      </main>
    );
  }
  if (!loaded) {
    return (
      <main className="page-width collection-page">
        <div className="empty-state" role="status">
          Loading seller portal…
        </div>
      </main>
    );
  }

  async function saveStore(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await registerSellerStore({
        storeName,
        slug,
        businessPhone,
        pickupCity,
        gstNumber,
        bio,
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save store.");
    } finally {
      setBusy(false);
    }
  }
  async function handleImagePick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const url = await uploadSellerImage(file);
      setProdImage(url);
      toast("Product image uploaded");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }
  function resetProductForm() {
    setEditingId("");
    setProdName("");
    setProdDesc("");
    setProdMaterial("");
    setProdPrice(299);
    setProdStock(15);
    setProdSizes("Free Size");
    setProdImage("/assets/category-0.webp");
  }
  async function saveProduct(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const sizes = prodSizes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await sellerUpsertProduct({
        id: editingId || undefined,
        name: prodName,
        category: prodCategory,
        description: prodDesc,
        material: prodMaterial,
        price: Number(prodPrice),
        image: prodImage,
        stock: Number(prodStock),
        sizes: sizes.length ? sizes : ["Free Size"],
      });
      resetProductForm();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save listing.");
    } finally {
      setBusy(false);
    }
  }
  function editListing(p: SellerProduct) {
    setEditingId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdPrice(p.price);
    setProdStock(p.variants[0]?.stock ?? 10);
    setProdSizes((p.sizes?.length ? p.sizes : ["Free Size"]).join(", "));
    setProdMaterial(p.material);
    setProdDesc(p.description);
    setProdImage(p.images[0] || "/assets/category-0.webp");
    setTab("listings");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const storeForm = (
    <form className="panel-card address-form" onSubmit={saveStore}>
      <h2>{dashboard ? "Store details" : "Register as a Seller / Supplier"}</h2>
      <p className="muted-meta">
        {dashboard
          ? "Update your business contact details and pickup location."
          : "Set up your supplier profile once. New listings are reviewed by an admin before going live."}
      </p>
      <div className="form-row">
        <label>
          Store name
          <input
            value={storeName}
            onChange={(e) => {
              const next = e.target.value;
              setStoreName(next);
              if (!dashboard) {
                setSlug(
                  next
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-+|-+$/g, "")
                    .slice(0, 48),
                );
              }
            }}
            required
            minLength={2}
            maxLength={70}
            placeholder="Kaveri Textiles"
          />
        </label>
        <label>
          Store handle (slug)
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            required
            minLength={3}
            maxLength={50}
            pattern="[a-z0-9][a-z0-9-]{1,48}[a-z0-9]"
            placeholder="kaveri-textiles"
          />
        </label>
      </div>
      <div className="form-row form-row-3">
        <label>
          Business phone
          <input
            value={businessPhone}
            onChange={(e) => setBusinessPhone(e.target.value)}
            maxLength={20}
            placeholder="9876543210"
          />
        </label>
        <label>
          Pickup city
          <input
            value={pickupCity}
            onChange={(e) => setPickupCity(e.target.value)}
            maxLength={80}
            placeholder="Surat"
          />
        </label>
        <label>
          GSTIN (optional)
          <input
            value={gstNumber}
            onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
            maxLength={20}
            placeholder="24ABCDE1234F1Z5"
          />
        </label>
      </div>
      <label>
        About your store
        <input
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={200}
          placeholder="Direct-from-loom cotton sarees and kurtis."
        />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <button className="button" disabled={busy}>
          {busy
            ? "Saving…"
            : dashboard
              ? "Save store profile"
              : "Open Seller Portal"}
        </button>
      </div>
    </form>
  );

  if (!dashboard) {
    return (
      <main className="page-width collection-page">
        <div className="page-heading">
          <div>
            <h1>
              Become a Seller <StoreIcon size={27} />
            </h1>
            <p>
              List your own products, reach shoppers and resellers, and track
              orders{backend === "demo" ? " (demo preview)" : ""}.
            </p>
          </div>
          <Link to="/" className="text-link">
            <ArrowLeft size={16} /> Storefront
          </Link>
        </div>
        {storeForm}
      </main>
    );
  }

  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            {dashboard.storeName} <StoreIcon size={27} />
          </h1>
          <p>
            Supplier Portal · @{dashboard.slug}
            {dashboard.pickupCity ? ` · ${dashboard.pickupCity}` : ""}
            {backend === "demo" ? " (demo preview)" : ""}
          </p>
        </div>
        <Link to="/" className="text-link">
          <ArrowLeft size={16} /> Storefront
        </Link>
      </div>
      {error && (
        <div className="inline-note" role="alert">
          {error}
        </div>
      )}
      <div className="kpi-grid kpi-grid-5">
        <div className="kpi-card">
          <span>Live listings</span>
          <strong>{dashboard.kpis.liveProducts}</strong>
        </div>
        <div className="kpi-card">
          <span>Pending review</span>
          <strong>{dashboard.kpis.pendingApprovals}</strong>
        </div>
        <div className="kpi-card">
          <span>Units sold</span>
          <strong>{dashboard.kpis.unitsSold}</strong>
        </div>
        <div className="kpi-card">
          <span>Pending payout</span>
          <strong>{money(dashboard.kpis.pendingPayout)}</strong>
        </div>
        <div className="kpi-card profit">
          <span>Settled payout</span>
          <strong>{money(dashboard.kpis.settledPayout)}</strong>
        </div>
      </div>
      <div className="auth-tabs admin-tabs">
        <button
          className={tab === "listings" ? "active" : ""}
          onClick={() => setTab("listings")}
        >
          Listings ({dashboard.products.length})
        </button>
        <button
          className={tab === "orders" ? "active" : ""}
          onClick={() => setTab("orders")}
        >
          Orders & Payouts ({dashboard.orders.length})
        </button>
        <button
          className={tab === "store" ? "active" : ""}
          onClick={() => setTab("store")}
        >
          Store profile
        </button>
      </div>
      {tab === "listings" && (
        <div className="reseller-layout">
          <form className="panel-card address-form" onSubmit={saveProduct}>
            <h2>{editingId ? "Edit listing" : "Upload new product"}</h2>
            <p className="muted-meta">
              {editingId
                ? "Editing a rejected listing resubmits it for admin review."
                : "New listings start as Pending and go live after admin approval."}
            </p>
            <div className="form-row form-row-3">
              <label>
                Product name
                <input
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  required
                  minLength={2}
                  placeholder="Handloom cotton kurta"
                />
              </label>
              <label>
                Category
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Your price (₹)
                <input
                  type="number"
                  min={1}
                  value={prodPrice}
                  onChange={(e) => setProdPrice(Number(e.target.value))}
                  required
                />
              </label>
            </div>
            <div className="form-row form-row-3">
              <label>
                Stock per size
                <input
                  type="number"
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(Number(e.target.value))}
                  required
                />
              </label>
              <label>
                Sizes (comma-separated)
                <input
                  value={prodSizes}
                  onChange={(e) => setProdSizes(e.target.value)}
                  placeholder="S, M, L, XL"
                />
              </label>
              <label>
                Material
                <input
                  value={prodMaterial}
                  onChange={(e) => setProdMaterial(e.target.value)}
                  placeholder="Pure Cotton"
                />
              </label>
            </div>
            <label>
              Description
              <input
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Fabric, fit, wash care, and what's in the box"
              />
            </label>
            <div className="seller-upload-row">
              <img
                src={prodImage || "/assets/category-0.webp"}
                alt="Listing preview"
                className="seller-img-preview"
              />
              <div className="seller-upload-controls">
                <label className="button secondary seller-file-btn">
                  <Upload size={15} />
                  {uploading ? "Uploading…" : "Upload photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    onChange={(e) => void handleImagePick(e.target.files?.[0])}
                  />
                </label>
                <input
                  aria-label="Image URL"
                  value={prodImage}
                  onChange={(e) => setProdImage(e.target.value)}
                  placeholder="Or paste image URL / /assets/category-0.webp"
                />
              </div>
            </div>
            <div className="form-actions">
              <button className="button" disabled={busy || uploading}>
                {busy
                  ? "Saving…"
                  : editingId
                    ? "Save changes"
                    : "Submit for approval"}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={resetProductForm}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
          <section className="panel-card">
            <h2>Your listings ({dashboard.products.length})</h2>
            {dashboard.products.length ? (
              <div className="admin-list">
                {dashboard.products.map((p) => (
                  <div className="admin-row" key={p.id}>
                    <div className="admin-prod-cell">
                      <img src={p.images[0]} alt={p.name} />
                      <div>
                        <strong>{p.name}</strong>{" "}
                        <span
                          className={`status-pill status-${p.approvalStatus}`}
                        >
                          {p.approvalStatus === "pending"
                            ? "Pending review"
                            : p.approvalStatus === "rejected"
                              ? "Rejected"
                              : p.active
                                ? "Live"
                                : "Paused"}
                        </span>
                        <div className="muted-meta">
                          {p.category} · {money(p.price)} · Stock: {p.stock} ·{" "}
                          {p.sizes.join(", ")}
                        </div>
                        {p.approvalStatus === "rejected" &&
                          p.rejectionReason && (
                            <div className="error">
                              Reason: {p.rejectionReason}
                            </div>
                          )}
                      </div>
                    </div>
                    <div className="form-actions">
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => editListing(p)}
                      >
                        {p.approvalStatus === "rejected"
                          ? "Edit & resubmit"
                          : "Edit"}
                      </button>
                      {p.active && (
                        <button
                          type="button"
                          className="remove-button"
                          aria-label={`Pause ${p.name}`}
                          onClick={async () => {
                            await sellerDeleteProduct(p.id);
                            await refresh();
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted-meta">
                No listings yet. Submit your first product using the form.
              </p>
            )}
          </section>
        </div>
      )}
      {tab === "orders" && (
        <section className="panel-card">
          {dashboard.orders.length ? (
            <div className="admin-list">
              {dashboard.orders.map((oi) => (
                <div className="admin-row" key={oi.id}>
                  <div>
                    <strong>{oi.orderNumber}</strong> · {oi.productName} (
                    {oi.size})
                    <div className="muted-meta">
                      Qty {oi.quantity} × {money(oi.unitPrice)}
                      {oi.city ? ` · Ship to ${oi.city}` : ""} ·{" "}
                      {orderDate(oi.createdAt)}
                    </div>
                  </div>
                  <div className="seller-order-meta">
                    <span className={`status-pill status-${oi.orderStatus}`}>
                      {oi.orderStatus}
                    </span>
                    <strong>{money(oi.sellerEarning)}</strong>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted-meta">
              Orders for your approved listings will appear here.
            </p>
          )}
        </section>
      )}
      {tab === "store" && storeForm}
    </main>
  );
}
function AdminPage() {
  const {
    profile,
    backend,
    getAdminDashboard,
    adminUpdateOrderStatus,
    adminUpsertProduct,
    adminDeleteProduct,
    adminReviewProduct,
    adminUpsertCoupon,
    adminSetUserAdmin,
  } = useStore();
  const [tab, setTab] = useState<
    "orders" | "products" | "coupons" | "sellers" | "resellers" | "users"
  >("orders");
  const [userFilter, setUserFilter] = useState<
    "all" | "customers" | "resellers" | "sellers" | "admins"
  >("all");
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodCategory, setProdCategory] = useState(categories[0]?.name || "Ethnic Wear");
  const [prodPrice, setProdPrice] = useState(299);
  const [prodStock, setProdStock] = useState(15);
  const [prodImage, setProdImage] = useState("/assets/category-0.webp");
  const [prodDesc, setProdDesc] = useState("");
  const [prodMaterial, setProdMaterial] = useState("");
  const [editingProdId, setEditingProdId] = useState<string>("");
  const [couponCode, setCouponCode] = useState("");
  const [couponDesc, setCouponDesc] = useState("");
  const [couponType, setCouponType] = useState<"percent" | "flat">("percent");
  const [couponValue, setCouponValue] = useState(10);
  const [couponMin, setCouponMin] = useState(499);
  const [couponMax, setCouponMax] = useState(300);

  async function refresh() {
    try {
      const data = await getAdminDashboard();
      setDashboard(data);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Admin access required.",
      );
      setDashboard(null);
    } finally {
      setLoaded(true);
    }
  }
  useEffect(() => {
    if (!profile) return;
    let active = true;
    void getAdminDashboard()
      .then((data) => {
        if (active) {
          setDashboard(data);
          setError("");
          setLoaded(true);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Admin access required.",
          );
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [profile, getAdminDashboard]);

  if (!profile) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="bag"
          title="Admin sign-in required"
          text="Log in with an administrator account to manage products, orders, and coupons."
          action="Log in"
          to="/auth?next=/admin"
        />
      </main>
    );
  }
  if (!loaded) {
    return (
      <main className="page-width collection-page">
        <div className="empty-state" role="status">
          Loading admin console…
        </div>
      </main>
    );
  }
  if (error || !dashboard) {
    return (
      <main className="page-width collection-page">
        <Empty
          icon="search"
          title="Admin access required"
          text={
            error ||
            "Mark your account as is_admin = true in Supabase profiles to unlock the Admin Console."
          }
          action="Back to home"
          to="/"
        />
      </main>
    );
  }

  async function saveProduct(e: FormEvent) {
    e.preventDefault();
    await adminUpsertProduct({
      id: editingProdId || undefined,
      name: prodName,
      category: prodCategory,
      description: prodDesc,
      material: prodMaterial,
      price: Number(prodPrice),
      image: prodImage,
      stock: Number(prodStock),
      sizes: ["Free Size"],
      active: true,
    });
    setEditingProdId("");
    setProdName("");
    setProdDesc("");
    setProdMaterial("");
    await refresh();
  }
  async function saveCoupon(e: FormEvent) {
    e.preventDefault();
    await adminUpsertCoupon({
      code: couponCode.toUpperCase(),
      description: couponDesc,
      discountType: couponType,
      discountValue: Number(couponValue),
      minSubtotal: Number(couponMin),
      maxDiscount: couponType === "percent" ? Number(couponMax) || null : null,
      active: true,
    });
    setCouponCode("");
    setCouponDesc("");
    await refresh();
  }

  return (
    <main className="page-width collection-page">
      <div className="page-heading">
        <div>
          <h1>
            Admin Console <ShieldCheck size={27} />
          </h1>
          <p>
            Manage orders, inventory, and coupons
            {backend === "demo" ? " (demo preview)" : ""}.
          </p>
        </div>
        <Link to="/" className="text-link">
          <ArrowLeft size={16} /> Storefront
        </Link>
      </div>
      <div className="kpi-grid admin-kpi-grid">
        <div className="kpi-card profit">
          <span>Gross revenue</span>
          <strong>{money(dashboard.kpis.revenue)}</strong>
        </div>
        <div className="kpi-card">
          <span>Active orders</span>
          <strong>{dashboard.kpis.orders}</strong>
        </div>
        <div className="kpi-card">
          <span>Live products</span>
          <strong>{dashboard.kpis.products}</strong>
        </div>
        <div className="kpi-card">
          <span>Pending review</span>
          <strong>{dashboard.kpis.pendingProducts ?? 0}</strong>
        </div>
        <div className="kpi-card">
          <span>Sellers</span>
          <strong>{dashboard.kpis.sellers ?? dashboard.sellers?.length ?? 0}</strong>
        </div>
        <div className="kpi-card">
          <span>Resellers</span>
          <strong>
            {dashboard.kpis.resellers ??
              dashboard.resellers?.filter((r) => !r.isDemo).length ??
              0}
          </strong>
        </div>
        <div className="kpi-card">
          <span>Users</span>
          <strong>{dashboard.kpis.users}</strong>
        </div>
      </div>
      <div className="auth-tabs admin-tabs">
        <button
          className={tab === "orders" ? "active" : ""}
          onClick={() => setTab("orders")}
        >
          Orders ({dashboard.orders.length})
        </button>
        <button
          className={tab === "products" ? "active" : ""}
          onClick={() => setTab("products")}
        >
          Products ({dashboard.products.length})
          {(dashboard.kpis.pendingProducts ?? 0) > 0
            ? ` · ${dashboard.kpis.pendingProducts} pending`
            : ""}
        </button>
        <button
          className={tab === "coupons" ? "active" : ""}
          onClick={() => setTab("coupons")}
        >
          Coupons ({dashboard.coupons.length})
        </button>
        <button
          className={tab === "sellers" ? "active" : ""}
          onClick={() => setTab("sellers")}
        >
          Sellers ({dashboard.sellers?.length ?? 0})
        </button>
        <button
          className={tab === "resellers" ? "active" : ""}
          onClick={() => setTab("resellers")}
        >
          Resellers ({dashboard.resellers?.filter((r) => !r.isDemo).length ?? 0})
        </button>
        <button
          className={tab === "users" ? "active" : ""}
          onClick={() => setTab("users")}
        >
          Users ({dashboard.users.length})
        </button>
      </div>
      {tab === "orders" && (
        <section className="panel-card">
          {dashboard.orders.length ? (
            <div className="admin-list">
              {dashboard.orders.map((ord) => (
                <div className="admin-row" key={ord.id}>
                  <div>
                    <strong>{ord.orderNumber}</strong> · {ord.customerName}
                    {ord.city ? ` (${ord.city})` : ""}
                    <div className="muted-meta">
                      {ord.itemCount} items · {money(ord.total)} ·{" "}
                      {ord.paymentMethod.toUpperCase()} ({ord.paymentStatus}) ·{" "}
                      {orderDate(ord.createdAt)}
                    </div>
                  </div>
                  <select
                    aria-label={`Status for ${ord.orderNumber}`}
                    value={ord.status}
                    onChange={async (e) => {
                      await adminUpdateOrderStatus(
                        ord.id,
                        e.target.value as Order["status"],
                      );
                      await refresh();
                    }}
                  >
                    <option value="placed">Placed</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted-meta">No orders placed yet.</p>
          )}
        </section>
      )}
      {tab === "products" && (
        <div className="reseller-layout">
          <form className="panel-card address-form" onSubmit={saveProduct}>
            <h2>{editingProdId ? "Edit product" : "Add new product"}</h2>
            <div className="form-row form-row-3">
              <label>
                Product name
                <input
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  required
                  placeholder="Silk festive dupatta"
                />
              </label>
              <label>
                Category
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Price (₹)
                <input
                  type="number"
                  min={0}
                  value={prodPrice}
                  onChange={(e) => setProdPrice(Number(e.target.value))}
                  required
                />
              </label>
            </div>
            <div className="form-row form-row-3">
              <label>
                Stock per size
                <input
                  type="number"
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(Number(e.target.value))}
                  required
                />
              </label>
              <label>
                Material
                <input
                  value={prodMaterial}
                  onChange={(e) => setProdMaterial(e.target.value)}
                  placeholder="Cotton"
                />
              </label>
              <label>
                Image path / URL
                <input
                  value={prodImage}
                  onChange={(e) => setProdImage(e.target.value)}
                  placeholder="/assets/category-0.webp"
                />
              </label>
            </div>
            <label>
              Description
              <input
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Short product description"
              />
            </label>
            <div className="form-actions">
              <button className="button">
                {editingProdId ? "Update product" : "Add product"}
              </button>
              {editingProdId && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setEditingProdId("");
                    setProdName("");
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
          <section className="panel-card">
            <div className="admin-list">
              {dashboard.products.map((p) => (
                <div className="admin-row" key={p.id}>
                  <div className="admin-prod-cell">
                    <img src={p.images[0]} alt={p.name} />
                    <div>
                      <strong>{p.name}</strong>{" "}
                      {p.approvalStatus && p.approvalStatus !== "approved" && (
                        <span
                          className={`status-pill status-${p.approvalStatus}`}
                        >
                          {p.approvalStatus === "pending"
                            ? "Pending approval"
                            : "Rejected"}
                        </span>
                      )}
                      <div className="muted-meta">
                        {p.category} · {money(p.price)} · Stock:{" "}
                        {p.variants.reduce((s, v) => s + v.stock, 0)}
                        {p.sellerName ? ` · Seller: ${p.sellerName}` : ""}{" "}
                        {p.active ? "" : "· Inactive"}
                      </div>
                      {p.approvalStatus === "rejected" && p.rejectionReason && (
                        <div className="error">Reason: {p.rejectionReason}</div>
                      )}
                    </div>
                  </div>
                  <div className="form-actions">
                    {p.approvalStatus === "pending" && (
                      <>
                        <button
                          type="button"
                          className="button"
                          onClick={async () => {
                            await adminReviewProduct(p.id, "approved");
                            await refresh();
                          }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={async () => {
                            const reason =
                              window.prompt(
                                "Optional rejection reason shown to seller:",
                                "",
                              ) || "";
                            await adminReviewProduct(p.id, "rejected", reason);
                            await refresh();
                          }}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        setEditingProdId(p.id);
                        setProdName(p.name);
                        setProdCategory(p.category);
                        setProdPrice(p.price);
                        setProdStock(p.variants[0]?.stock ?? 10);
                        setProdImage(p.images[0] || "/assets/category-0.webp");
                        setProdDesc(p.description);
                        setProdMaterial(p.material);
                      }}
                    >
                      Edit
                    </button>
                    {p.active && (
                      <button
                        type="button"
                        className="remove-button"
                        aria-label={`Deactivate ${p.name}`}
                        onClick={async () => {
                          await adminDeleteProduct(p.id);
                          await refresh();
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {tab === "coupons" && (
        <div className="reseller-layout">
          <form className="panel-card address-form" onSubmit={saveCoupon}>
            <h2>Create / update coupon</h2>
            <div className="form-row form-row-3">
              <label>
                Code
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="MEGA20"
                  required
                  minLength={3}
                />
              </label>
              <label>
                Type
                <select
                  value={couponType}
                  onChange={(e) =>
                    setCouponType(e.target.value as "percent" | "flat")
                  }
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="flat">Flat (₹)</option>
                </select>
              </label>
              <label>
                Discount value
                <input
                  type="number"
                  min={1}
                  value={couponValue}
                  onChange={(e) => setCouponValue(Number(e.target.value))}
                  required
                />
              </label>
            </div>
            <div className="form-row form-row-3">
              <label>
                Min subtotal (₹)
                <input
                  type="number"
                  min={0}
                  value={couponMin}
                  onChange={(e) => setCouponMin(Number(e.target.value))}
                />
              </label>
              <label>
                Max discount (₹)
                <input
                  type="number"
                  min={0}
                  value={couponMax}
                  onChange={(e) => setCouponMax(Number(e.target.value))}
                />
              </label>
              <label>
                Description
                <input
                  value={couponDesc}
                  onChange={(e) => setCouponDesc(e.target.value)}
                  placeholder="20% off orders above ₹499"
                  required
                />
              </label>
            </div>
            <button className="button">Save coupon</button>
          </form>
          <section className="panel-card">
            <div className="admin-list">
              {dashboard.coupons.map((c: AdminCoupon) => (
                <div className="admin-row" key={c.code}>
                  <div>
                    <strong>{c.code}</strong> · {c.description}
                    <div className="muted-meta">
                      Min {money(c.minSubtotal)} ·{" "}
                      {c.discountType === "percent"
                        ? `${c.discountValue}%${c.maxDiscount ? ` (max ${money(c.maxDiscount)})` : ""}`
                        : `Flat ${money(c.discountValue)}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={async () => {
                      await adminUpsertCoupon({ ...c, active: !c.active });
                      await refresh();
                    }}
                  >
                    {c.active ? "Disable" : "Enable"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {tab === "sellers" && (
        <section className="panel-card">
          {dashboard.sellers?.length ? (
            <div className="admin-list">
              {dashboard.sellers.map((s) => (
                <div className="admin-row" key={s.id}>
                  <div>
                    <strong>{s.storeName}</strong>{" "}
                    <span className="status-pill">{s.status}</span>
                    <div className="muted-meta">
                      @{s.slug}
                      {s.ownerName ? ` · Owner: ${s.ownerName}` : ""}
                      {s.ownerEmail ? ` (${s.ownerEmail})` : ""}
                    </div>
                    <div className="muted-meta">
                      {s.businessPhone ? `Phone: ${s.businessPhone} · ` : ""}
                      {s.pickupCity ? `${s.pickupCity} · ` : ""}
                      {s.gstNumber ? `GST: ${s.gstNumber} · ` : ""}
                      {s.productCount} listings ({s.liveCount} live,{" "}
                      {s.pendingCount} pending) · Joined {orderDate(s.createdAt)}
                    </div>
                  </div>
                  <strong>{money(s.totalSales)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted-meta">
              No third-party sellers registered yet. Share{" "}
              <Link to="/seller">/seller</Link> to onboard suppliers.
            </p>
          )}
        </section>
      )}
      {tab === "resellers" && (
        <section className="panel-card">
          {dashboard.resellers?.length ? (
            <div className="admin-list">
              {dashboard.resellers.map((r) => (
                <div className="admin-row" key={r.id}>
                  <div>
                    <strong>{r.shopName}</strong>{" "}
                    {r.isDemo ? (
                      <span className="status-pill status-pending">Demo</span>
                    ) : (
                      <span className="status-pill status-approved">
                        Customer Reseller
                      </span>
                    )}
                    <div className="muted-meta">
                      <Link to={`/shop/${r.slug}`}>/shop/{r.slug}</Link>
                      {r.ownerName ? ` · ${r.ownerName}` : ""}
                      {r.ownerEmail ? ` (${r.ownerEmail})` : ""}
                    </div>
                    <div className="muted-meta">
                      {r.itemsCount} products · {r.views} views ·{" "}
                      {r.ordersCount}{" "}
                      {r.ordersCount === 1 ? "order" : "orders"} · Joined{" "}
                      {orderDate(r.createdAt)}
                    </div>
                  </div>
                  <div className="seller-order-meta">
                    <span className="muted-meta">Profit</span>
                    <strong>{money(r.totalProfit)}</strong>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted-meta">No reseller shops created yet.</p>
          )}
        </section>
      )}
      {tab === "users" && (() => {
        const filteredUsers = dashboard.users.filter((u) => {
          if (userFilter === "admins") return u.isAdmin;
          if (userFilter === "sellers") return Boolean(u.sellerSlug);
          if (userFilter === "resellers") return Boolean(u.shopSlug);
          if (userFilter === "customers")
            return !u.isAdmin && !u.sellerSlug && !u.shopSlug;
          return true;
        });
        const counts = {
          all: dashboard.users.length,
          customers: dashboard.users.filter(
            (u) => !u.isAdmin && !u.sellerSlug && !u.shopSlug,
          ).length,
          resellers: dashboard.users.filter((u) => Boolean(u.shopSlug)).length,
          sellers: dashboard.users.filter((u) => Boolean(u.sellerSlug)).length,
          admins: dashboard.users.filter((u) => u.isAdmin).length,
        };
        return (
          <section className="panel-card">
            <div className="role-filter-row" role="tablist" aria-label="Filter users by role">
              {(
                [
                  ["all", `All (${counts.all})`],
                  ["customers", `Customers (${counts.customers})`],
                  ["resellers", `Resellers (${counts.resellers})`],
                  ["sellers", `Sellers (${counts.sellers})`],
                  ["admins", `Admins (${counts.admins})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={userFilter === key}
                  className={`role-filter-chip ${userFilter === key ? "active" : ""}`}
                  onClick={() => setUserFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {filteredUsers.length ? (
              <div className="admin-list">
                {filteredUsers.map((u) => (
                  <div className="admin-row" key={u.id}>
                    <div>
                      <strong>{u.name}</strong>{" "}
                      {u.isAdmin && <span className="status-pill">Admin</span>}{" "}
                      {u.sellerSlug && (
                        <span className="status-pill status-pending">Seller</span>
                      )}{" "}
                      {u.shopSlug && (
                        <span className="status-pill status-approved">
                          Reseller
                        </span>
                      )}{" "}
                      {!u.isAdmin && !u.sellerSlug && !u.shopSlug && (
                        <span className="status-pill role-customer">
                          Customer
                        </span>
                      )}
                      <div className="muted-meta">
                        {u.email}
                        {u.phone ? ` · ${u.phone}` : ""}
                        {u.city ? ` · ${u.city}` : ""}
                      </div>
                      <div className="muted-meta">
                        Joined {orderDate(u.createdAt)} · {u.orderCount}{" "}
                        {u.orderCount === 1 ? "order" : "orders"} · Spent{" "}
                        {money(u.totalSpent)}
                        {u.sellerStoreName && (
                          <> · Store: {u.sellerStoreName} (@{u.sellerSlug})</>
                        )}
                        {u.shopSlug && (
                          <>
                            {" "}
                            · Reseller shop:{" "}
                            <Link to={`/shop/${u.shopSlug}`}>
                              {u.resellerShopName || u.shopSlug}
                            </Link>{" "}
                            ({u.resellerItemsCount ?? 0} items,{" "}
                            {money(u.resellerTotalProfit ?? 0)} profit)
                          </>
                        )}
                      </div>
                    </div>
                    {u.id !== profile.id ? (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={async () => {
                          await adminSetUserAdmin(u.id, !u.isAdmin);
                          await refresh();
                        }}
                      >
                        {u.isAdmin ? "Remove Admin" : "Make Admin"}
                      </button>
                    ) : (
                      <span className="muted-meta">You</span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted-meta">No accounts match this filter.</p>
            )}
          </section>
        );
      })()}
    </main>
  );
}
function Shell() {
  const { notice, storageError, loading, error, reload, clearError, profile } =
      useStore(),
    location = useLocation(),
    [shopProduct, setShopProduct] = useState<Product | null>(null);
  return (
    <ResellerModalContext.Provider
      value={(p) => {
        if (!profile?.isAdmin) setShopProduct(p);
      }}
    >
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
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderDetailPage />} />
            <Route path="/seller" element={<SellerPortalPage />} />
            <Route path="/reseller" element={<ResellerDashboardPage />} />
            <Route path="/shop/:slug" element={<ResellerShopPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/callback" element={<AuthPage />} />
            <Route path="/auth/reset" element={<ResetPasswordPage />} />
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
      {shopProduct && !profile?.isAdmin && (
        <AddToShopModal
          product={shopProduct}
          onClose={() => setShopProduct(null)}
        />
      )}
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
    </ResellerModalContext.Provider>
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
