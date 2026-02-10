import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, PostItem } from "../api";

type FeedCategory = "all" | "parties" | "promotions" | "news";

const categoryLabels: Record<FeedCategory, string> = {
  all: "Все",
  parties: "Вечеринки",
  promotions: "Акции",
  news: "Новости"
};

function normalizeCategory(post: PostItem): Exclude<FeedCategory, "all"> {
  if (post.category === "parties" || post.category === "promotions" || post.category === "news") {
    return post.category;
  }
  return "news";
}

export default function Home() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<FeedCategory>("all");
  const navigate = useNavigate();

  useEffect(() => {
    api
      .getPosts()
      .then(setPosts)
      .finally(() => setLoading(false));
  }, []);

  const filteredPosts = useMemo(() => {
    if (activeCategory === "all") return posts;
    return posts.filter((post) => normalizeCategory(post) === activeCategory);
  }, [activeCategory, posts]);

  return (
    <div className="home-screen">
      <div className="container home-container">
        <section className="home-hero">
          <div className="home-brand-row">
            <div className="home-logo">⦿</div>
            <h1 className="home-brand-title">NUDE Bar</h1>
          </div>
          <p className="home-subtitle">Управляй бронью и смотри анонсы прямо здесь.</p>
          <button className="button home-booking-button" onClick={() => navigate("/booking")}>
            <span>Забронировать столик</span>
            <small>Без звонков • 30 секунд</small>
          </button>
        </section>

        <section className="home-actions card">
          <Link to="/menu" className="home-action-link pressable-card">
            <span className="home-action-icon">🍸</span>
            <span>Барная карта</span>
          </Link>
          <div className="home-divider" />
          <Link to="/banquet" className="home-action-link pressable-card">
            <span className="home-action-icon">🧾</span>
            <span>Аренда зала</span>
          </Link>
        </section>

        <section className="card feed-card">
          <div className="section-header">
            <div className="title feed-title">Лента</div>
          </div>

          <div className="feed-chips">
            {(["all", "parties", "promotions", "news"] as FeedCategory[]).map((category) => (
              <button
                key={category}
                className={`feed-chip ${activeCategory === category ? "active" : ""}`}
                onClick={() => setActiveCategory(category)}
              >
                {categoryLabels[category]}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="muted">Загрузка...</p>
          ) : filteredPosts.length === 0 ? (
            <div className="feed-empty-state">Сейчас в этой категории пусто. Скоро добавим новые анонсы ✨</div>
          ) : (
            <div className="post-feed">
              {filteredPosts.map((post) => (
                <Link key={post.id} to={`/posts/${post.id}`} className="card hero-post home-post-card pressable-card">
                  <div className="hero-image">{post.imageUrl && <img src={post.imageUrl} alt={post.title} />}</div>
                  <div className="hero-body">
                    <div className="post-title">{post.title}</div>
                    <div className="post-excerpt">{post.body}</div>
                    <div className="post-footer-row">
                      {normalizeCategory(post) === "parties" && (
                        <>
                          <span className="pill">
                            Вход: {post.entryType === "paid" && post.entryPrice != null ? `${post.entryPrice} ₽` : "Свободный"}
                          </span>
                          <span className="pill">18+</span>
                        </>
                      )}
                      <span className="pill">{categoryLabels[normalizeCategory(post)]}</span>
                      <span className="post-date">{new Date(post.eventDate).toLocaleDateString("ru-RU")}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
