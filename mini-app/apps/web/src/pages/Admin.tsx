import { useEffect, useMemo, useState } from "react";
import Header from "../components/Header";
import { api, AdminBooking, BanquetLeadItem, MenuCategory, PostItem } from "../api";

export default function Admin() {
  const [reservations, setReservations] = useState<AdminBooking[]>([]);
  const [reservationsLoading, setReservationsLoading] = useState(false);
  const [reservationsLoaded, setReservationsLoaded] = useState(false);
  const [reservationsError, setReservationsError] = useState<string | null>(null);
  const [reservationBusyId, setReservationBusyId] = useState<string | null>(null);
  const [editingReservationId, setEditingReservationId] = useState<string | null>(null);
  const [reservationDraft, setReservationDraft] = useState<Partial<AdminBooking>>({});

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [menu, setMenu] = useState<MenuCategory[]>([]);
  const [banquetLeads, setBanquetLeads] = useState<BanquetLeadItem[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const [postTitle, setPostTitle] = useState("");
  const [postDate, setPostDate] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postCategory, setPostCategory] = useState<"news" | "parties" | "promotions">("news");
  const [postEntryType, setPostEntryType] = useState<"free" | "paid">("free");
  const [postEntryPrice, setPostEntryPrice] = useState<number | "">("");
  const [postImageUrl, setPostImageUrl] = useState("");
  const [postImageFile, setPostImageFile] = useState<File | null>(null);
  const [postButtonLabel, setPostButtonLabel] = useState("");
  const [postButtonUrl, setPostButtonUrl] = useState("");
  const [postPinned, setPostPinned] = useState(false);
  const [postActive, setPostActive] = useState(true);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState<number>(0);
  const [itemCategory, setItemCategory] = useState("");
  const [menuImportFile, setMenuImportFile] = useState<File | null>(null);
  const [menuImportKey, setMenuImportKey] = useState(0);
  const isPostButtonValid = (!postButtonLabel && !postButtonUrl) || (postButtonLabel && postButtonUrl);
  const isPartyEntryValid =
    postCategory !== "parties" ||
    postEntryType === "free" ||
    (postEntryPrice !== "" && Number(postEntryPrice) >= 0 && Number(postEntryPrice) <= 100000);

  const loadReservations = async (options?: { force?: boolean }) => {
    if (reservationsLoading) return;
    if (!options?.force && reservationsLoaded) return;
    try {
      setReservationsLoading(true);
      setReservationsError(null);
      const data = await api.adminReservations();
      setReservations(data);
      setReservationsLoaded(true);
    } catch {
      const message = "Не удалось загрузить брони из Google Sheets.";
      setReservationsError(message);
      setStatus(message);
    } finally {
      setReservationsLoading(false);
    }
  };

  const reload = async () => {
    try {
      const [postList, menuList, leadList] = await Promise.all([api.adminPosts(), api.adminMenu(), api.adminBanquetLeads()]);
      setPosts(postList);
      setMenu(menuList);
      setBanquetLeads(leadList);
      setStatus(null);
    } catch {
      setStatus("Нет доступа или ошибка загрузки.");
    }
  };

  useEffect(() => {
    reload();
    loadReservations();
  }, []);

  const createOrUpdatePost = async () => {
    let uploadedImageUrl = postImageUrl;
    if (postImageFile) {
      const { imageUrl } = await api.adminUploadImage(postImageFile);
      uploadedImageUrl = imageUrl;
    }

    const payload = {
      title: postTitle,
      body: postBody,
      eventDate: postDate,
      category: postCategory,
      entryType: postCategory === "parties" ? postEntryType : undefined,
      entryPrice: postCategory === "parties" && postEntryType === "paid" ? Number(postEntryPrice) : null,
      imageUrl: uploadedImageUrl || undefined,
      buttonLabel: postButtonLabel || undefined,
      buttonUrl: postButtonUrl || undefined,
      pinned: postPinned,
      isActive: postActive
    };

    if (editingPostId) {
      await api.adminUpdatePost(editingPostId, payload);
    } else {
      await api.adminCreatePost(payload);
    }

    setPostTitle("");
    setPostBody("");
    setPostDate("");
    setPostCategory("news");
    setPostEntryType("free");
    setPostEntryPrice("");
    setPostImageUrl("");
    setPostImageFile(null);
    setPostButtonLabel("");
    setPostButtonUrl("");
    setPostPinned(false);
    setPostActive(true);
    setEditingPostId(null);
    reload();
  };

  const editPost = (post: PostItem) => {
    setPostTitle(post.title);
    setPostBody(post.body);
    setPostDate(post.eventDate.slice(0, 16));
    setPostCategory(post.category ?? "news");
    setPostEntryType(post.entryType ?? "free");
    setPostEntryPrice(post.entryPrice ?? "");
    setPostImageUrl(post.imageUrl ?? "");
    setPostImageFile(null);
    setPostButtonLabel(post.buttonLabel ?? "");
    setPostButtonUrl(post.buttonUrl ?? "");
    setPostPinned(post.pinned ?? false);
    setPostActive(post.isActive ?? true);
    setEditingPostId(post.id);
  };

  const createCategory = async () => {
    await api.adminCreateCategory({ name: categoryName });
    setCategoryName("");
    reload();
  };

  const createMenuItem = async () => {
    await api.adminCreateMenuItem({ categoryId: itemCategory, name: itemName, price: itemPrice });
    setItemName("");
    setItemPrice(0);
    reload();
  };

  const importMenu = async () => {
    if (!menuImportFile) return;
    try {
      await api.adminImportMenu(menuImportFile);
      setStatus("Меню успешно импортировано.");
      setMenuImportFile(null);
      setMenuImportKey((value) => value + 1);
      reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.startsWith("invalid_headers")) {
        setStatus("Не удалось импортировать меню: проверьте названия колонок (Коктейль, Категория, Цена, Описание).");
      } else if (message.startsWith("invalid_payload:row_")) {
        const rowNumber = message.split("row_")[1];
        setStatus(`Ошибка в строке ${rowNumber}: проверьте заполнение названия, категории и цены.`);
      } else {
        setStatus("Не удалось импортировать меню. Проверьте файл XLSX и попробуйте ещё раз.");
      }
    }
  };

  const startEditReservation = (reservation: AdminBooking) => {
    setEditingReservationId(reservation.tgid);
    setReservationDraft({ ...reservation });
  };

  const saveReservation = async () => {
    if (!editingReservationId) return;
    const original = reservations.find((item) => item.tgid === editingReservationId);
    if (!original) return;

    const patch: Record<string, string | number | null> = {};
    if (reservationDraft.datetime !== undefined && reservationDraft.datetime !== original.datetime) patch.datetime = reservationDraft.datetime;
    if (reservationDraft.table !== undefined && Number(reservationDraft.table) !== Number(original.table)) patch.table = Number(reservationDraft.table);
    if (reservationDraft.name !== undefined && reservationDraft.name !== original.name) patch.name = reservationDraft.name;
    if (reservationDraft.phone !== undefined && reservationDraft.phone !== original.phone) patch.phone = reservationDraft.phone;
    if (reservationDraft.guests !== undefined && Number(reservationDraft.guests) !== Number(original.guests)) patch.guests = Number(reservationDraft.guests);
    if ((reservationDraft.comment ?? "") !== (original.comment ?? "")) patch.comment = reservationDraft.comment ?? "";
    if (Number(reservationDraft.deposit ?? 0) !== Number(original.deposit ?? 0)) patch.deposit = Number(reservationDraft.deposit ?? 0);

    if (Object.keys(patch).length === 0) {
      setEditingReservationId(null);
      setReservationDraft({});
      return;
    }

    try {
      setReservationBusyId(editingReservationId);
      await api.adminUpdateReservationByTgId(editingReservationId, patch);
      await loadReservations();
      setEditingReservationId(null);
      setReservationDraft({});
    } catch {
      alert("Не удалось обновить бронь.");
    } finally {
      setReservationBusyId(null);
    }
  };

  const deleteReservation = async (tgId: string) => {
    if (!confirm("Удалить эту бронь?")) return;
    try {
      setReservationBusyId(tgId);
      await api.adminDeleteReservationByTgId(tgId);
      setReservations((prev) => prev.filter((item) => item.tgid !== tgId));
      if (editingReservationId === tgId) {
        setEditingReservationId(null);
        setReservationDraft({});
      }
    } catch {
      alert("Не удалось удалить бронь.");
    } finally {
      setReservationBusyId(null);
    }
  };

  const onBanquetConfirm = async (id: string) => {
    await api.adminConfirmBanquetLead(id);
    reload();
  };

  const onBanquetDelete = async (id: string) => {
    if (!confirm("Удалить заявку на банкет?")) return;
    await api.adminDeleteBanquetLead(id);
    reload();
  };

  const reservationCards = useMemo(
    () =>
      reservations.map((item) => (
        <div key={item.tgid} className="card">
          <div><strong>{item.datetime}</strong></div>
          <div className="muted">Стол: {item.table} · Гости: {item.guests}</div>
          <div className="muted">Имя: {item.name}</div>
          <div className="muted">Телефон: {item.phone}</div>
          <div className="muted">Комментарий: {item.comment || "—"}</div>
          <div className="muted">Депозит: {item.deposit ?? 0} ₽</div>
          <div className="actions-row admin-small-actions">
            <button className="button secondary" disabled={reservationBusyId === item.tgid} onClick={() => startEditReservation(item)}>
              Изменить
            </button>
            <button className="button secondary" disabled={reservationBusyId === item.tgid} onClick={() => deleteReservation(item.tgid)}>
              Удалить
            </button>
          </div>

          {editingReservationId === item.tgid && (
            <div className="card list">
              <input className="input" value={String(reservationDraft.datetime ?? "")} onChange={(e) => setReservationDraft((v) => ({ ...v, datetime: e.target.value }))} placeholder="Дата и время" />
              <input className="input" type="number" value={Number(reservationDraft.table ?? 0)} onChange={(e) => setReservationDraft((v) => ({ ...v, table: Number(e.target.value) }))} placeholder="Стол" />
              <input className="input" value={String(reservationDraft.name ?? "")} onChange={(e) => setReservationDraft((v) => ({ ...v, name: e.target.value }))} placeholder="Имя" />
              <input className="input" value={String(reservationDraft.phone ?? "")} onChange={(e) => setReservationDraft((v) => ({ ...v, phone: e.target.value }))} placeholder="Телефон" />
              <input className="input" type="number" value={Number(reservationDraft.guests ?? 1)} onChange={(e) => setReservationDraft((v) => ({ ...v, guests: Number(e.target.value) }))} placeholder="Гости" />
              <input className="input" value={String(reservationDraft.comment ?? "")} onChange={(e) => setReservationDraft((v) => ({ ...v, comment: e.target.value }))} placeholder="Комментарий" />
              <input className="input" type="number" value={Number(reservationDraft.deposit ?? 0)} onChange={(e) => setReservationDraft((v) => ({ ...v, deposit: Number(e.target.value) }))} placeholder="Депозит" />
              <div className="actions-row admin-small-actions">
                <button className="button" disabled={reservationBusyId === item.tgid} onClick={saveReservation}>Сохранить</button>
                <button
                  className="button secondary"
                  disabled={reservationBusyId === item.tgid}
                  onClick={() => {
                    setEditingReservationId(null);
                    setReservationDraft({});
                  }}
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      )),
    [reservations, editingReservationId, reservationDraft, reservationBusyId]
  );

  return (
    <div>
      <Header title="Админ-панель" />
      <div className="container">
        {status && <div className="card">{status}</div>}

        <details className="menu-details admin-accordion" onToggle={(e) => (e.currentTarget.open ? loadReservations() : undefined)}>
          <summary>Брони ({reservations.length})</summary>
          <div className="card list admin-section-body">
            {reservationsLoading && <div className="muted">Загрузка...</div>}
            {!reservationsLoading && reservationsError && <div className="muted">{reservationsError}</div>}
            {!reservationsLoading && !reservationsError && reservations.length === 0 && <div className="muted">Пока нет актуальных броней.</div>}
            {!reservationsLoading && reservationCards}
          </div>
        </details>

        <details className="menu-details admin-accordion">
          <summary>Меню</summary>
          <div className="card list admin-section-body">
            <div className="card">
              <div className="muted">Импортируйте XLSX с колонками: Коктейль, Категория, Цена, Описание.</div>
              <input
                key={menuImportKey}
                className="input"
                type="file"
                accept=".xlsx"
                onChange={(e) => setMenuImportFile(e.target.files?.[0] ?? null)}
              />
              <button className="button block" disabled={!menuImportFile} onClick={importMenu}>
                Импорт меню (.XLSX)
              </button>
              <button
                className="button secondary block"
                disabled={menu.length === 0}
                onClick={async () => {
                  await api.adminClearMenu();
                  reload();
                }}
              >
                Очистить меню
              </button>
            </div>
            <input className="input" placeholder="Новая категория" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />
            <button className="button block" disabled={!categoryName} onClick={createCategory}>
              Добавить категорию
            </button>
            <select className="input" value={itemCategory} onChange={(e) => setItemCategory(e.target.value)}>
              <option value="">Выберите категорию</option>
              {menu.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <input className="input" placeholder="Название напитка" value={itemName} onChange={(e) => setItemName(e.target.value)} />
            <input className="input" type="number" placeholder="Цена" value={itemPrice} onChange={(e) => setItemPrice(Number(e.target.value))} />
            <button className="button block" disabled={!itemName || !itemCategory} onClick={createMenuItem}>
              Добавить позицию
            </button>
            {menu.length === 0 && <div className="muted">Пока нет категорий и позиций.</div>}
            {menu.length > 0 && (
              <details className="menu-details">
                <summary>Показать добавленные позиции</summary>
                <div className="list">
                  {menu.map((category) => (
                    <div key={category.id} className="card list">
                      <div className="title">{category.name}</div>
                      <button
                        className="button secondary"
                        onClick={async () => {
                          await api.adminDeleteCategory(category.id);
                          reload();
                        }}
                      >
                        Удалить категорию
                      </button>
                      {category.items.length === 0 && <div className="muted">Пока нет позиций.</div>}
                      {category.items.map((item) => (
                        <div key={item.id} className="card">
                          <div>{item.name}</div>
                          <div className="muted">{item.price} ₽</div>
                          <button
                            className="button secondary"
                            onClick={async () => {
                              await api.adminDeleteMenuItem(item.id);
                              reload();
                            }}
                          >
                            Удалить позицию
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </details>

        <details className="menu-details admin-accordion" open>
          <summary>Лента постов ({posts.length})</summary>
          <div className="card list admin-section-body">
            <input className="input" placeholder="Название" value={postTitle} onChange={(e) => setPostTitle(e.target.value)} />
            <input className="input" type="datetime-local" value={postDate} onChange={(e) => setPostDate(e.target.value)} />
            <select className="input" value={postCategory} onChange={(e) => setPostCategory(e.target.value as "news" | "parties" | "promotions") }>
              <option value="news">Новости</option>
              <option value="parties">Вечеринки</option>
              <option value="promotions">Акции</option>
            </select>
            {postCategory === "parties" && (
              <>
                <select className="input" value={postEntryType} onChange={(e) => setPostEntryType(e.target.value as "free" | "paid") }>
                  <option value="free">Свободный</option>
                  <option value="paid">Платный</option>
                </select>
                {postEntryType === "paid" && (
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={100000}
                    placeholder="Стоимость входа (руб.)"
                    value={postEntryPrice}
                    onChange={(e) => setPostEntryPrice(e.target.value === "" ? "" : Number(e.target.value))}
                  />
                )}
              </>
            )}
            <input className="input" type="file" accept="image/*" onChange={(e) => setPostImageFile(e.target.files?.[0] ?? null)} />
            <textarea className="input" placeholder="Описание" value={postBody} onChange={(e) => setPostBody(e.target.value)} />
            <input className="input" placeholder="Текст кнопки (опционально)" value={postButtonLabel} onChange={(e) => setPostButtonLabel(e.target.value)} />
            <input className="input" placeholder="Ссылка для кнопки (опционально)" value={postButtonUrl} onChange={(e) => setPostButtonUrl(e.target.value)} />
            <div className="toggle-row">
              <label className="toggle">
                <input type="checkbox" checked={postPinned} onChange={(e) => setPostPinned(e.target.checked)} />
                <span>Закрепить сверху</span>
              </label>
              <label className="toggle">
                <input type="checkbox" checked={postActive} onChange={(e) => setPostActive(e.target.checked)} />
                <span>Показывать в ленте</span>
              </label>
            </div>
            {!isPostButtonValid && <div className="muted">Если указываете кнопку, заполните и текст, и ссылку.</div>}
            {!isPartyEntryValid && <div className="muted">Для платного входа укажите стоимость от 0 до 100000 ₽.</div>}
            <button className="button block" disabled={!postTitle || !postDate || !postBody || !isPostButtonValid || !isPartyEntryValid} onClick={createOrUpdatePost}>
              {editingPostId ? "Сохранить изменения" : "Добавить пост"}
            </button>
            {editingPostId && (
              <button
                className="button secondary block"
                onClick={() => {
                  setEditingPostId(null);
                  setPostTitle("");
                  setPostBody("");
                  setPostDate("");
                  setPostCategory("news");
                  setPostEntryType("free");
                  setPostEntryPrice("");
                  setPostImageFile(null);
                  setPostImageUrl("");
                  setPostButtonLabel("");
                  setPostButtonUrl("");
                  setPostPinned(false);
                  setPostActive(true);
                }}
              >
                Отменить редактирование
              </button>
            )}

            {posts.length === 0 && <div className="muted">Пока нет постов.</div>}
            {posts.map((post) => (
              <details key={post.id} className="post-item-accordion">
                <summary>
                  <div className="admin-post-summary">
                    <div>{post.title}</div>
                    <div className="muted">{new Date(post.eventDate).toLocaleString()}</div>
                    <div className="muted">
                      {post.pinned ? "Закреплён" : "Обычный"} · {post.isActive ? "Показывается" : "Скрыт"} · Категория: {post.category ?? "news"}
                      {(post.category ?? "news") === "parties" &&
                        ` · Вход: ${post.entryType === "paid" && post.entryPrice != null ? `${post.entryPrice} ₽` : "Свободный"}`}
                    </div>
                  </div>
                </summary>
                <div className="card">
                  <div className="admin-post-actions-scroll" role="group" aria-label="Управление постом">
                    <div className="admin-post-actions-row">
                      <button
                        className="button secondary"
                        onClick={async () => {
                          await api.adminMovePost(post.id, "up");
                          reload();
                        }}
                      >
                        Вверх
                      </button>
                      <button
                        className="button secondary"
                        onClick={async () => {
                          await api.adminMovePost(post.id, "down");
                          reload();
                        }}
                      >
                        Вниз
                      </button>
                      <button className="button secondary" onClick={() => editPost(post)}>
                        Редактировать
                      </button>
                      <button
                        className="button secondary"
                        onClick={async () => {
                          await api.adminDeletePost(post.id);
                          reload();
                        }}
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </details>

        <details className="menu-details admin-accordion">
          <summary>Заявки на банкеты ({banquetLeads.length})</summary>
          <div className="card list admin-section-body">
            {banquetLeads.length === 0 && <div className="muted">Пока нет заявок.</div>}
            {banquetLeads.map((lead) => (
              <div key={lead.id} className={`card ${lead.confirmed ? "banquet-confirmed" : ""}`}>
                <div>{new Date(lead.date).toLocaleDateString()} · {lead.guestCount} гостей</div>
                <div className="muted">Бюджет: {lead.budget ?? 0} ₽</div>
                <div className="muted">Телефон: {lead.contact}</div>
                <div className="muted">Комментарий: {lead.comment ?? "—"}</div>
                <div className="actions-row admin-small-actions">
                  <button className="button secondary" disabled={Boolean(lead.confirmed)} onClick={() => onBanquetConfirm(lead.id)}>
                    Подтвердить
                  </button>
                  <button className="button secondary" onClick={() => onBanquetDelete(lead.id)}>
                    Удалить
                  </button>
                </div>
              </div>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}
