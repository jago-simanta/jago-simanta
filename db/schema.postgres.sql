-- ============================================================================
-- JAGO SIMANTA (জাগো সীমান্ত)
-- Tagline: সত্যের সন্ধানে, মানুষের পাশে।
-- PostgreSQL schema for the local social-platform build.
--
-- Honest scope notes:
--   * This file defines structure only. It contains no seed users, no seed
--     earnings, and no seed payments.
--   * Money rows (earnings / payouts / transactions / orders) must only be
--     marked confirmed, paid, or succeeded after a real configured provider
--     confirms them. Nothing in this schema fabricates earnings or payments.
--   * Production use still requires configuration: a hosted PostgreSQL
--     database, HTTPS hosting, object storage for media, email/SMS, push
--     notifications, a payment provider, and (for AI) a Gemini API key.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pg_trgm;    -- trigram search indexes

-- ----------------------------------------------------------------------------
-- Enum types
-- ----------------------------------------------------------------------------

CREATE TYPE user_role          AS ENUM ('user', 'creator', 'business', 'moderator', 'admin');
CREATE TYPE user_status        AS ENUM ('active', 'suspended', 'banned', 'deleted');
CREATE TYPE friend_status      AS ENUM ('pending', 'accepted', 'declined');
CREATE TYPE group_privacy      AS ENUM ('public', 'private', 'secret');
CREATE TYPE group_member_role  AS ENUM ('admin', 'moderator', 'member');
CREATE TYPE group_member_state AS ENUM ('pending', 'approved', 'banned');
CREATE TYPE audience_type      AS ENUM ('public', 'friends', 'only_me', 'group', 'page_followers');
-- 'news' is the extra JAGO SIMANTA news-upload type, kept separate from
-- ordinary social posts (headline / category / place live on posts).
CREATE TYPE post_type          AS ENUM ('text', 'photo', 'video', 'reel', 'news', 'story_share', 'link', 'live');
CREATE TYPE post_status        AS ENUM ('draft', 'pending', 'published', 'rejected', 'removed');
CREATE TYPE media_type         AS ENUM ('image', 'video', 'audio', 'file');
CREATE TYPE media_status       AS ENUM ('uploading', 'ready', 'failed', 'removed');
CREATE TYPE story_media_type   AS ENUM ('photo', 'video', 'text');
-- The 7 reactions.
CREATE TYPE reaction_type      AS ENUM ('like', 'love', 'haha', 'wow', 'sad', 'angry', 'care');
CREATE TYPE share_target_type  AS ENUM ('timeline', 'group', 'page', 'message');
CREATE TYPE conversation_type  AS ENUM ('direct', 'group');
CREATE TYPE message_type       AS ENUM ('text', 'image', 'video', 'audio', 'file', 'system');
CREATE TYPE message_status     AS ENUM ('sent', 'delivered', 'read', 'edited', 'deleted');
CREATE TYPE event_privacy      AS ENUM ('public', 'private');
CREATE TYPE event_status       AS ENUM ('draft', 'published', 'cancelled', 'completed');
CREATE TYPE event_rsvp_status  AS ENUM ('going', 'interested', 'declined', 'invited');
CREATE TYPE product_condition  AS ENUM ('new', 'used');
CREATE TYPE product_status     AS ENUM ('draft', 'active', 'sold', 'removed');
CREATE TYPE order_status       AS ENUM ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'refunded');
CREATE TYPE notification_type  AS ENUM (
    'friend_request', 'friend_accepted', 'new_follower', 'post_reaction',
    'post_comment', 'comment_reply', 'post_share', 'mention', 'message',
    'group_invite', 'group_post', 'page_post', 'event_invite', 'event_reminder',
    'order_update', 'support_reply', 'moderation', 'system'
);
CREATE TYPE report_status      AS ENUM ('pending', 'reviewing', 'resolved', 'dismissed');
CREATE TYPE moderation_action  AS ENUM (
    'warn', 'remove_post', 'remove_comment', 'suspend_user', 'ban_user',
    'restore_post', 'restore_comment', 'dismiss_report'
);
CREATE TYPE creator_status     AS ENUM ('pending', 'approved', 'suspended', 'rejected');
CREATE TYPE verification_state AS ENUM ('unverified', 'pending', 'verified', 'rejected');
CREATE TYPE earning_source     AS ENUM ('ads', 'stars', 'subscriptions', 'bonuses', 'other');
CREATE TYPE earning_status     AS ENUM ('pending', 'confirmed', 'paid', 'reversed');
CREATE TYPE payout_status      AS ENUM ('requested', 'processing', 'paid', 'failed', 'cancelled');
CREATE TYPE advertiser_status  AS ENUM ('active', 'suspended', 'closed');
CREATE TYPE campaign_status    AS ENUM ('draft', 'active', 'paused', 'completed', 'rejected');
CREATE TYPE ad_status          AS ENUM ('draft', 'pending_review', 'approved', 'rejected', 'active', 'paused');
CREATE TYPE transaction_type   AS ENUM ('payment', 'payout', 'ad_spend', 'refund', 'earning', 'other');
CREATE TYPE transaction_status AS ENUM ('pending', 'succeeded', 'failed', 'refunded', 'cancelled');
CREATE TYPE ticket_status      AS ENUM ('open', 'pending', 'resolved', 'closed');
CREATE TYPE ticket_priority    AS ENUM ('low', 'normal', 'high', 'urgent');

-- ----------------------------------------------------------------------------
-- updated_at trigger helper
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- ============================================================================
-- Accounts: users, profiles, sessions
-- ============================================================================

CREATE TABLE users (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username          text NOT NULL,
    display_name      text NOT NULL,
    email             text,
    phone             text,
    -- Store only a strong password hash (e.g. bcrypt/argon2), never plaintext.
    password_hash     text NOT NULL,
    role              user_role   NOT NULL DEFAULT 'user',
    status            user_status NOT NULL DEFAULT 'active',
    email_verified_at timestamptz,
    phone_verified_at timestamptz,
    locale            text NOT NULL DEFAULT 'bn',
    timezone          text NOT NULL DEFAULT 'Asia/Dhaka',
    last_login_at     timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    deleted_at        timestamptz,
    CONSTRAINT users_username_not_blank CHECK (btrim(username) <> ''),
    CONSTRAINT users_display_name_not_blank CHECK (btrim(display_name) <> ''),
    CONSTRAINT users_contact_present CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE UNIQUE INDEX users_username_lower_uidx ON users (lower(username));
CREATE UNIQUE INDEX users_email_lower_uidx    ON users (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX users_phone_uidx          ON users (phone)        WHERE phone IS NOT NULL;
CREATE INDEX users_status_idx     ON users (status);
CREATE INDEX users_created_at_idx ON users (created_at DESC);

CREATE TABLE profiles (
    user_id             uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    bio                 text,
    avatar_url          text,
    cover_url           text,
    location            text,
    hometown            text,
    website             text,
    work                text,
    education           text,
    relationship_status text,
    date_of_birth       date,
    gender              text,
    -- Per-field visibility choices, e.g. {"location":"friends"}.
    privacy             jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Store hashes of tokens, never the raw tokens.
    token_hash         text NOT NULL UNIQUE,
    refresh_token_hash text UNIQUE,
    device_name        text,
    ip_address         inet,
    user_agent         text,
    expires_at         timestamptz NOT NULL,
    revoked_at         timestamptz,
    last_seen_at       timestamptz NOT NULL DEFAULT now(),
    created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx    ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at) WHERE revoked_at IS NULL;

-- ============================================================================
-- Social graph: friends, followers, blocks
-- ============================================================================

CREATE TABLE friends (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    addressee_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status       friend_status NOT NULL DEFAULT 'pending',
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT friends_not_self CHECK (requester_id <> addressee_id)
);
-- One row per unordered pair, whichever direction the request went.
CREATE UNIQUE INDEX friends_pair_uidx
    ON friends (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX friends_addressee_status_idx ON friends (addressee_id, status);
CREATE INDEX friends_requester_status_idx ON friends (requester_id, status);

CREATE TABLE followers (
    follower_id  uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    following_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, following_id),
    CONSTRAINT followers_not_self CHECK (follower_id <> following_id)
);
CREATE INDEX followers_following_idx ON followers (following_id, created_at DESC);

CREATE TABLE blocks (
    blocker_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    blocked_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reason     text,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CONSTRAINT blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON blocks (blocked_id);

-- ============================================================================
-- Groups and Pages (defined before posts: posts can belong to either)
-- ============================================================================

CREATE TABLE groups (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug         text NOT NULL UNIQUE,
    name         text NOT NULL,
    description  text,
    privacy      group_privacy NOT NULL DEFAULT 'public',
    cover_url    text,
    rules        jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_by   uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    member_count integer NOT NULL DEFAULT 0 CHECK (member_count >= 0),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    deleted_at   timestamptz
);
CREATE INDEX groups_created_by_idx ON groups (created_by);
CREATE INDEX groups_name_trgm_idx  ON groups USING gin (name gin_trgm_ops);

CREATE TABLE group_members (
    group_id   uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role       group_member_role  NOT NULL DEFAULT 'member',
    state      group_member_state NOT NULL DEFAULT 'approved',
    invited_by uuid REFERENCES users (id) ON DELETE SET NULL,
    joined_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user_idx ON group_members (user_id, state);

CREATE TABLE pages (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug           text NOT NULL UNIQUE,
    name           text NOT NULL,
    category       text,
    bio            text,
    avatar_url     text,
    cover_url      text,
    website        text,
    email          text,
    phone          text,
    address        text,
    -- Verification is granted by a real review process, never self-set.
    is_verified    boolean NOT NULL DEFAULT false,
    owner_id       uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    follower_count integer NOT NULL DEFAULT 0 CHECK (follower_count >= 0),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    deleted_at     timestamptz
);
CREATE INDEX pages_owner_idx     ON pages (owner_id);
CREATE INDEX pages_name_trgm_idx ON pages USING gin (name gin_trgm_ops);

CREATE TABLE page_followers (
    page_id               uuid NOT NULL REFERENCES pages (id) ON DELETE CASCADE,
    user_id               uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    notifications_enabled boolean NOT NULL DEFAULT true,
    created_at            timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (page_id, user_id)
);
CREATE INDEX page_followers_user_idx ON page_followers (user_id, created_at DESC);

-- ============================================================================
-- Events
-- ============================================================================

CREATE TABLE events (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organizer_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    page_id      uuid REFERENCES pages (id) ON DELETE SET NULL,
    group_id     uuid REFERENCES groups (id) ON DELETE SET NULL,
    title        text NOT NULL,
    description  text,
    cover_url    text,
    location     text,
    privacy      event_privacy NOT NULL DEFAULT 'public',
    status       event_status  NOT NULL DEFAULT 'draft',
    starts_at    timestamptz NOT NULL,
    ends_at      timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT events_time_order CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX events_starts_at_idx  ON events (starts_at);
CREATE INDEX events_organizer_idx  ON events (organizer_id, starts_at DESC);
CREATE INDEX events_page_idx       ON events (page_id, starts_at DESC)  WHERE page_id IS NOT NULL;
CREATE INDEX events_group_idx      ON events (group_id, starts_at DESC) WHERE group_id IS NOT NULL;

CREATE TABLE event_rsvps (
    event_id   uuid NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status     event_rsvp_status NOT NULL DEFAULT 'interested',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, user_id)
);
CREATE INDEX event_rsvps_user_idx ON event_rsvps (user_id, status);

-- ============================================================================
-- Marketplace: products, orders
-- (orders.payment_transaction_id is added after transactions exists)
-- ============================================================================

CREATE TABLE products (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    page_id        uuid REFERENCES pages (id) ON DELETE SET NULL,
    title          text NOT NULL,
    description    text,
    category       text,
    condition      product_condition NOT NULL DEFAULT 'new',
    status         product_status    NOT NULL DEFAULT 'draft',
    price_amount   numeric(14, 2) NOT NULL CHECK (price_amount >= 0),
    currency       char(3) NOT NULL DEFAULT 'BDT',
    stock_quantity integer CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
    location       text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    deleted_at     timestamptz
);
CREATE INDEX products_seller_idx        ON products (seller_id, created_at DESC);
CREATE INDEX products_status_created_idx ON products (status, created_at DESC);
CREATE INDEX products_category_idx      ON products (category) WHERE category IS NOT NULL;
CREATE INDEX products_title_trgm_idx    ON products USING gin (title gin_trgm_ops);

CREATE TABLE orders (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id               uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    seller_id              uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    product_id             uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
    quantity               integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price             numeric(14, 2) NOT NULL CHECK (unit_price >= 0),
    total_amount           numeric(14, 2) NOT NULL CHECK (total_amount >= 0),
    currency               char(3) NOT NULL DEFAULT 'BDT',
    status                 order_status NOT NULL DEFAULT 'pending',
    shipping_address       jsonb NOT NULL DEFAULT '{}'::jsonb,
    payment_transaction_id uuid,  -- FK added below, after transactions
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orders_buyer_not_seller CHECK (buyer_id <> seller_id)
);
CREATE INDEX orders_buyer_idx   ON orders (buyer_id, created_at DESC);
CREATE INDEX orders_seller_idx  ON orders (seller_id, created_at DESC);
CREATE INDEX orders_product_idx ON orders (product_id);
CREATE INDEX orders_status_idx  ON orders (status, created_at DESC);

-- ============================================================================
-- Stories (before posts: a story_share post can point at a story)
-- ============================================================================

CREATE TABLE stories (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    page_id     uuid REFERENCES pages (id) ON DELETE SET NULL,
    media_type  story_media_type NOT NULL DEFAULT 'photo',
    media_url   text,
    caption     text,
    background  text,
    audience    audience_type NOT NULL DEFAULT 'friends',
    view_count  integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
    expires_at  timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    created_at  timestamptz NOT NULL DEFAULT now(),
    deleted_at  timestamptz,
    CONSTRAINT stories_media_or_caption CHECK (media_url IS NOT NULL OR caption IS NOT NULL)
);
CREATE INDEX stories_user_created_idx ON stories (user_id, created_at DESC);
CREATE INDEX stories_active_idx       ON stories (expires_at) WHERE deleted_at IS NULL;

-- ============================================================================
-- Posts and media
-- ============================================================================

CREATE TABLE posts (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    page_id          uuid REFERENCES pages (id) ON DELETE SET NULL,
    group_id         uuid REFERENCES groups (id) ON DELETE SET NULL,
    -- For type = 'story_share': the story being shared.
    story_id         uuid REFERENCES stories (id) ON DELETE SET NULL,
    -- For a re-share of another post.
    shared_post_id   uuid REFERENCES posts (id) ON DELETE SET NULL,
    type             post_type     NOT NULL DEFAULT 'text',
    audience         audience_type NOT NULL DEFAULT 'public',
    status           post_status   NOT NULL DEFAULT 'published',
    body             text,
    -- Video / reel fields.
    title            text,
    description      text,
    hashtags         text[] NOT NULL DEFAULT '{}',
    -- Extra news-upload fields (type = 'news' only; separate upload flow).
    headline         text,
    category         text,
    place            text,
    link_url         text,
    is_pinned        boolean NOT NULL DEFAULT false,
    -- Cached counters; keep them honest by updating from real rows only.
    reaction_count   integer NOT NULL DEFAULT 0 CHECK (reaction_count >= 0),
    comment_count    integer NOT NULL DEFAULT 0 CHECK (comment_count >= 0),
    share_count      integer NOT NULL DEFAULT 0 CHECK (share_count >= 0),
    view_count       integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
    published_at     timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    deleted_at       timestamptz,
    CONSTRAINT posts_page_or_group_not_both
        CHECK (page_id IS NULL OR group_id IS NULL),
    CONSTRAINT posts_news_has_headline
        CHECK (type <> 'news' OR (headline IS NOT NULL AND btrim(headline) <> '')),
    CONSTRAINT posts_has_content
        CHECK (body IS NOT NULL OR title IS NOT NULL OR headline IS NOT NULL
               OR link_url IS NOT NULL OR shared_post_id IS NOT NULL
               OR story_id IS NOT NULL OR type IN ('photo', 'video', 'reel', 'live'))
);
CREATE INDEX posts_author_created_idx ON posts (author_id, created_at DESC);
CREATE INDEX posts_feed_idx           ON posts (status, audience, created_at DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX posts_type_created_idx   ON posts (type, created_at DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX posts_group_created_idx  ON posts (group_id, created_at DESC)
    WHERE group_id IS NOT NULL;
CREATE INDEX posts_page_created_idx   ON posts (page_id, created_at DESC)
    WHERE page_id IS NOT NULL;
CREATE INDEX posts_news_category_idx  ON posts (category, created_at DESC)
    WHERE type = 'news';
CREATE INDEX posts_hashtags_gin_idx   ON posts USING gin (hashtags);
CREATE INDEX posts_headline_trgm_idx  ON posts USING gin (headline gin_trgm_ops)
    WHERE headline IS NOT NULL;
CREATE INDEX posts_body_trgm_idx      ON posts USING gin (body gin_trgm_ops)
    WHERE body IS NOT NULL;

CREATE TABLE media (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    post_id          uuid REFERENCES posts (id) ON DELETE CASCADE,
    story_id         uuid REFERENCES stories (id) ON DELETE CASCADE,
    product_id       uuid REFERENCES products (id) ON DELETE CASCADE,
    type             media_type   NOT NULL,
    status           media_status NOT NULL DEFAULT 'ready',
    url              text NOT NULL,
    storage_key      text UNIQUE,
    thumbnail_url    text,
    mime_type        text,
    size_bytes       bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
    width            integer CHECK (width IS NULL OR width > 0),
    height           integer CHECK (height IS NULL OR height > 0),
    duration_seconds numeric(10, 2) CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
    alt_text         text,
    sort_order       integer NOT NULL DEFAULT 0,
    metadata         jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at       timestamptz NOT NULL DEFAULT now(),
    -- A media row belongs to at most one parent (none = standalone, e.g. avatar).
    CONSTRAINT media_single_parent
        CHECK (num_nonnulls(post_id, story_id, product_id) <= 1)
);
CREATE INDEX media_post_idx    ON media (post_id, sort_order)    WHERE post_id IS NOT NULL;
CREATE INDEX media_story_idx   ON media (story_id)               WHERE story_id IS NOT NULL;
CREATE INDEX media_product_idx ON media (product_id, sort_order) WHERE product_id IS NOT NULL;
CREATE INDEX media_owner_idx   ON media (owner_id, created_at DESC);

-- ============================================================================
-- Comments, reactions, shares, saved posts
-- ============================================================================

CREATE TABLE comments (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id           uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
    author_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    parent_comment_id uuid REFERENCES comments (id) ON DELETE CASCADE,
    media_id          uuid REFERENCES media (id) ON DELETE SET NULL,
    body              text,
    status            post_status NOT NULL DEFAULT 'published',
    reaction_count    integer NOT NULL DEFAULT 0 CHECK (reaction_count >= 0),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    deleted_at        timestamptz,
    CONSTRAINT comments_has_content CHECK (body IS NOT NULL OR media_id IS NOT NULL)
);
CREATE INDEX comments_post_created_idx   ON comments (post_id, created_at);
CREATE INDEX comments_author_idx         ON comments (author_id, created_at DESC);
CREATE INDEX comments_parent_idx         ON comments (parent_comment_id)
    WHERE parent_comment_id IS NOT NULL;

CREATE TABLE reactions (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    post_id    uuid REFERENCES posts (id) ON DELETE CASCADE,
    comment_id uuid REFERENCES comments (id) ON DELETE CASCADE,
    story_id   uuid REFERENCES stories (id) ON DELETE CASCADE,
    type       reaction_type NOT NULL DEFAULT 'like',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    -- Exactly one target.
    CONSTRAINT reactions_single_target
        CHECK (num_nonnulls(post_id, comment_id, story_id) = 1)
);
-- One reaction per user per target; changing type updates the same row.
CREATE UNIQUE INDEX reactions_user_post_uidx
    ON reactions (user_id, post_id) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX reactions_user_comment_uidx
    ON reactions (user_id, comment_id) WHERE comment_id IS NOT NULL;
CREATE UNIQUE INDEX reactions_user_story_uidx
    ON reactions (user_id, story_id) WHERE story_id IS NOT NULL;
CREATE INDEX reactions_post_type_idx    ON reactions (post_id, type)    WHERE post_id IS NOT NULL;
CREATE INDEX reactions_comment_type_idx ON reactions (comment_id, type) WHERE comment_id IS NOT NULL;

CREATE TABLE shares (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    post_id         uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
    target_type     share_target_type NOT NULL DEFAULT 'timeline',
    target_group_id uuid REFERENCES groups (id) ON DELETE SET NULL,
    target_page_id  uuid REFERENCES pages (id) ON DELETE SET NULL,
    caption         text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT shares_target_matches CHECK (
        (target_type = 'group' AND target_group_id IS NOT NULL)
        OR (target_type = 'page' AND target_page_id IS NOT NULL)
        OR target_type IN ('timeline', 'message')
    )
);
CREATE INDEX shares_post_idx ON shares (post_id, created_at DESC);
CREATE INDEX shares_user_idx ON shares (user_id, created_at DESC);

CREATE TABLE saved_posts (
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    post_id         uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
    collection_name text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, post_id)
);
CREATE INDEX saved_posts_user_created_idx ON saved_posts (user_id, created_at DESC);

-- ============================================================================
-- Messenger: conversations, members, messages
-- ============================================================================

CREATE TABLE conversations (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type            conversation_type NOT NULL DEFAULT 'direct',
    title           text,
    created_by      uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    last_message_at timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversations_last_message_idx ON conversations (last_message_at DESC NULLS LAST);

CREATE TABLE conversation_members (
    conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role            group_member_role NOT NULL DEFAULT 'member',
    joined_at       timestamptz NOT NULL DEFAULT now(),
    last_read_at    timestamptz,
    muted_until     timestamptz,
    left_at         timestamptz,
    PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX conversation_members_user_idx ON conversation_members (user_id)
    WHERE left_at IS NULL;

CREATE TABLE messages (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    sender_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reply_to_id     uuid REFERENCES messages (id) ON DELETE SET NULL,
    media_id        uuid REFERENCES media (id) ON DELETE SET NULL,
    type            message_type   NOT NULL DEFAULT 'text',
    status          message_status NOT NULL DEFAULT 'sent',
    body            text,
    edited_at       timestamptz,
    deleted_at      timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT messages_has_content CHECK (body IS NOT NULL OR media_id IS NOT NULL)
);
CREATE INDEX messages_conversation_created_idx ON messages (conversation_id, created_at);
CREATE INDEX messages_sender_idx               ON messages (sender_id, created_at DESC);

-- ============================================================================
-- Notifications
-- ============================================================================

CREATE TABLE notifications (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,  -- recipient
    actor_id    uuid REFERENCES users (id) ON DELETE SET NULL,          -- who caused it
    type        notification_type NOT NULL,
    title       text,
    body        text,
    entity_type text,   -- e.g. 'post', 'group', 'event', 'order'
    entity_id   uuid,
    post_id     uuid REFERENCES posts (id) ON DELETE CASCADE,
    comment_id  uuid REFERENCES comments (id) ON DELETE CASCADE,
    is_read     boolean NOT NULL DEFAULT false,
    read_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_unread_idx  ON notifications (user_id)
    WHERE is_read = false;

-- ============================================================================
-- Safety: reports, moderation actions
-- ============================================================================

CREATE TABLE reports (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reported_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
    post_id          uuid REFERENCES posts (id) ON DELETE SET NULL,
    comment_id       uuid REFERENCES comments (id) ON DELETE SET NULL,
    message_id       uuid REFERENCES messages (id) ON DELETE SET NULL,
    group_id         uuid REFERENCES groups (id) ON DELETE SET NULL,
    page_id          uuid REFERENCES pages (id) ON DELETE SET NULL,
    product_id       uuid REFERENCES products (id) ON DELETE SET NULL,
    reason           text NOT NULL,
    details          text,
    status           report_status NOT NULL DEFAULT 'pending',
    reviewed_by      uuid REFERENCES users (id) ON DELETE SET NULL,
    reviewed_at      timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT reports_has_target CHECK (
        num_nonnulls(reported_user_id, post_id, comment_id, message_id,
                     group_id, page_id, product_id) >= 1
    )
);
CREATE INDEX reports_status_created_idx ON reports (status, created_at);
CREATE INDEX reports_reporter_idx       ON reports (reporter_id, created_at DESC);
CREATE INDEX reports_post_idx           ON reports (post_id) WHERE post_id IS NOT NULL;

CREATE TABLE moderation_actions (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    moderator_id   uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    report_id      uuid REFERENCES reports (id) ON DELETE SET NULL,
    target_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
    post_id        uuid REFERENCES posts (id) ON DELETE SET NULL,
    comment_id     uuid REFERENCES comments (id) ON DELETE SET NULL,
    action         moderation_action NOT NULL,
    reason         text,
    expires_at     timestamptz,  -- e.g. end of a temporary suspension
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_actions_moderator_idx ON moderation_actions (moderator_id, created_at DESC);
CREATE INDEX moderation_actions_target_idx    ON moderation_actions (target_user_id, created_at DESC)
    WHERE target_user_id IS NOT NULL;
CREATE INDEX moderation_actions_report_idx    ON moderation_actions (report_id)
    WHERE report_id IS NOT NULL;

-- ============================================================================
-- Creator, monetization, payouts
-- Money here is real-or-nothing: rows are created from provider-confirmed
-- events only. No fake earnings, no fake payouts.
-- ============================================================================

CREATE TABLE creator_accounts (
    id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                   uuid NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    page_id                   uuid REFERENCES pages (id) ON DELETE SET NULL,
    display_name              text,
    category                  text,
    status                    creator_status     NOT NULL DEFAULT 'pending',
    kyc_status                verification_state NOT NULL DEFAULT 'unverified',
    tax_status                verification_state NOT NULL DEFAULT 'unverified',
    -- Stays false until a real payout method is configured and verified.
    payout_method_configured  boolean NOT NULL DEFAULT false,
    -- Stays false until eligibility review + provider configuration are done.
    monetization_enabled      boolean NOT NULL DEFAULT false,
    created_at                timestamptz NOT NULL DEFAULT now(),
    updated_at                timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payouts (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_account_id uuid NOT NULL REFERENCES creator_accounts (id) ON DELETE RESTRICT,
    amount             numeric(14, 2) NOT NULL CHECK (amount > 0),
    currency           char(3) NOT NULL DEFAULT 'BDT',
    status             payout_status NOT NULL DEFAULT 'requested',
    provider           text,        -- e.g. bank / mobile-money provider name
    provider_reference text,        -- set only from the provider's response
    requested_at       timestamptz NOT NULL DEFAULT now(),
    paid_at            timestamptz, -- set only when the provider confirms payment
    failure_reason     text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payouts_paid_has_time CHECK (status <> 'paid' OR paid_at IS NOT NULL)
);
CREATE UNIQUE INDEX payouts_provider_reference_uidx
    ON payouts (provider, provider_reference)
    WHERE provider IS NOT NULL AND provider_reference IS NOT NULL;
CREATE INDEX payouts_creator_created_idx ON payouts (creator_account_id, created_at DESC);
CREATE INDEX payouts_status_idx          ON payouts (status, created_at);

CREATE TABLE earnings (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_account_id uuid NOT NULL REFERENCES creator_accounts (id) ON DELETE RESTRICT,
    payout_id          uuid REFERENCES payouts (id) ON DELETE SET NULL,
    source             earning_source NOT NULL,
    -- Provider-side reference; unique so the same earning is never double-counted.
    source_reference   text,
    amount             numeric(14, 2) NOT NULL CHECK (amount >= 0),
    currency           char(3) NOT NULL DEFAULT 'BDT',
    status             earning_status NOT NULL DEFAULT 'pending',
    earned_at          timestamptz NOT NULL DEFAULT now(),
    confirmed_at       timestamptz, -- set only on provider confirmation
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT earnings_confirmed_has_time
        CHECK (status NOT IN ('confirmed', 'paid') OR confirmed_at IS NOT NULL)
);
CREATE UNIQUE INDEX earnings_source_reference_uidx
    ON earnings (source, source_reference) WHERE source_reference IS NOT NULL;
CREATE INDEX earnings_creator_status_idx ON earnings (creator_account_id, status, earned_at DESC);
CREATE INDEX earnings_payout_idx         ON earnings (payout_id) WHERE payout_id IS NOT NULL;

-- ============================================================================
-- Business, advertisers, campaigns, ads, transactions
-- ============================================================================

CREATE TABLE business_accounts (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id            uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    legal_name          text,
    display_name        text NOT NULL,
    email               text,
    phone               text,
    website             text,
    verification_status verification_state NOT NULL DEFAULT 'unverified',
    status              advertiser_status  NOT NULL DEFAULT 'active',
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_accounts_owner_idx ON business_accounts (owner_id);

CREATE TABLE advertisers (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_account_id uuid REFERENCES business_accounts (id) ON DELETE SET NULL,
    user_id             uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    name                text NOT NULL,
    status              advertiser_status NOT NULL DEFAULT 'active',
    billing_currency    char(3) NOT NULL DEFAULT 'BDT',
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX advertisers_user_idx     ON advertisers (user_id);
CREATE INDEX advertisers_business_idx ON advertisers (business_account_id)
    WHERE business_account_id IS NOT NULL;

CREATE TABLE campaigns (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    advertiser_id   uuid NOT NULL REFERENCES advertisers (id) ON DELETE CASCADE,
    name            text NOT NULL,
    objective       text,
    status          campaign_status NOT NULL DEFAULT 'draft',
    daily_budget    numeric(14, 2) CHECK (daily_budget IS NULL OR daily_budget >= 0),
    lifetime_budget numeric(14, 2) CHECK (lifetime_budget IS NULL OR lifetime_budget >= 0),
    currency        char(3) NOT NULL DEFAULT 'BDT',
    starts_at       timestamptz,
    ends_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT campaigns_time_order CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX campaigns_advertiser_idx ON campaigns (advertiser_id, created_at DESC);
CREATE INDEX campaigns_status_idx     ON campaigns (status, starts_at);

CREATE TABLE ads (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id     uuid NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
    page_id         uuid REFERENCES pages (id) ON DELETE SET NULL,
    post_id         uuid REFERENCES posts (id) ON DELETE SET NULL,
    headline        text,
    body            text,
    media_url       text,
    destination_url text,
    call_to_action  text,
    status          ad_status NOT NULL DEFAULT 'draft',
    -- Real counters only, incremented by actual served impressions/clicks.
    impressions     bigint NOT NULL DEFAULT 0 CHECK (impressions >= 0),
    clicks          bigint NOT NULL DEFAULT 0 CHECK (clicks >= 0),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ads_campaign_idx ON ads (campaign_id, status);
CREATE INDEX ads_status_idx   ON ads (status, created_at DESC);

CREATE TABLE transactions (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             uuid REFERENCES users (id) ON DELETE SET NULL,
    business_account_id uuid REFERENCES business_accounts (id) ON DELETE SET NULL,
    order_id            uuid REFERENCES orders (id) ON DELETE SET NULL,
    payout_id           uuid REFERENCES payouts (id) ON DELETE SET NULL,
    campaign_id         uuid REFERENCES campaigns (id) ON DELETE SET NULL,
    type                transaction_type   NOT NULL,
    status              transaction_status NOT NULL DEFAULT 'pending',
    amount              numeric(14, 2) NOT NULL CHECK (amount >= 0),
    currency            char(3) NOT NULL DEFAULT 'BDT',
    provider            text,  -- payment provider; NULL until one is configured
    provider_reference  text,  -- set only from the provider's response
    idempotency_key     text UNIQUE,
    metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    -- A transaction can be marked succeeded only with a provider reference.
    CONSTRAINT transactions_succeeded_has_provider
        CHECK (status <> 'succeeded' OR provider_reference IS NOT NULL)
);
CREATE UNIQUE INDEX transactions_provider_reference_uidx
    ON transactions (provider, provider_reference)
    WHERE provider IS NOT NULL AND provider_reference IS NOT NULL;
CREATE INDEX transactions_user_created_idx     ON transactions (user_id, created_at DESC)
    WHERE user_id IS NOT NULL;
CREATE INDEX transactions_order_idx            ON transactions (order_id)
    WHERE order_id IS NOT NULL;
CREATE INDEX transactions_status_created_idx   ON transactions (status, created_at DESC);

-- Close the orders <-> transactions loop now that transactions exists.
ALTER TABLE orders
    ADD CONSTRAINT orders_payment_transaction_fk
    FOREIGN KEY (payment_transaction_id) REFERENCES transactions (id) ON DELETE SET NULL;
CREATE INDEX orders_payment_transaction_idx ON orders (payment_transaction_id)
    WHERE payment_transaction_id IS NOT NULL;

-- ============================================================================
-- Support, admin audit, gaming
-- ============================================================================

CREATE TABLE support_tickets (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    assigned_to uuid REFERENCES users (id) ON DELETE SET NULL,
    category    text,
    subject     text NOT NULL,
    status      ticket_status   NOT NULL DEFAULT 'open',
    priority    ticket_priority NOT NULL DEFAULT 'normal',
    resolved_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_tickets_user_idx     ON support_tickets (user_id, created_at DESC);
CREATE INDEX support_tickets_status_idx   ON support_tickets (status, priority, created_at);
CREATE INDEX support_tickets_assigned_idx ON support_tickets (assigned_to, status)
    WHERE assigned_to IS NOT NULL;

CREATE TABLE support_replies (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id        uuid NOT NULL REFERENCES support_tickets (id) ON DELETE CASCADE,
    author_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    body             text NOT NULL,
    is_internal_note boolean NOT NULL DEFAULT false,
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_replies_ticket_idx ON support_replies (ticket_id, created_at);

CREATE TABLE admin_logs (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id    uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    action      text NOT NULL,
    entity_type text,
    entity_id   uuid,
    details     jsonb NOT NULL DEFAULT '{}'::jsonb,
    ip_address  inet,
    user_agent  text,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_logs_admin_created_idx ON admin_logs (admin_id, created_at DESC);
CREATE INDEX admin_logs_entity_idx        ON admin_logs (entity_type, entity_id)
    WHERE entity_id IS NOT NULL;

CREATE TABLE game_scores (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    game_slug   text NOT NULL,
    score       bigint NOT NULL CHECK (score >= 0),
    level       integer CHECK (level IS NULL OR level >= 0),
    metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
    achieved_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_scores_leaderboard_idx ON game_scores (game_slug, score DESC, achieved_at);
CREATE INDEX game_scores_user_idx        ON game_scores (user_id, achieved_at DESC);

-- ============================================================================
-- updated_at triggers
-- ============================================================================

CREATE TRIGGER users_set_updated_at            BEFORE UPDATE ON users            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER profiles_set_updated_at         BEFORE UPDATE ON profiles         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER friends_set_updated_at          BEFORE UPDATE ON friends          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER groups_set_updated_at           BEFORE UPDATE ON groups           FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER pages_set_updated_at            BEFORE UPDATE ON pages            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER events_set_updated_at           BEFORE UPDATE ON events           FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER event_rsvps_set_updated_at      BEFORE UPDATE ON event_rsvps      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER products_set_updated_at         BEFORE UPDATE ON products         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_set_updated_at           BEFORE UPDATE ON orders           FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER posts_set_updated_at            BEFORE UPDATE ON posts            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER comments_set_updated_at         BEFORE UPDATE ON comments         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER reactions_set_updated_at        BEFORE UPDATE ON reactions        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER conversations_set_updated_at    BEFORE UPDATE ON conversations    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER reports_set_updated_at          BEFORE UPDATE ON reports          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER creator_accounts_set_updated_at BEFORE UPDATE ON creator_accounts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payouts_set_updated_at          BEFORE UPDATE ON payouts          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER earnings_set_updated_at         BEFORE UPDATE ON earnings         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER business_accounts_set_updated_at BEFORE UPDATE ON business_accounts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER advertisers_set_updated_at      BEFORE UPDATE ON advertisers      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER campaigns_set_updated_at        BEFORE UPDATE ON campaigns        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER ads_set_updated_at              BEFORE UPDATE ON ads              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER transactions_set_updated_at     BEFORE UPDATE ON transactions     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER support_tickets_set_updated_at  BEFORE UPDATE ON support_tickets  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- Helpful view: reaction counts per post, by type
-- ============================================================================

CREATE VIEW post_reaction_counts AS
SELECT post_id, type, count(*)::integer AS total
FROM reactions
WHERE post_id IS NOT NULL
GROUP BY post_id, type;


-- ============================================================================
-- Phase 3 additions (mirror of SQLite migration in server/db.mjs)
-- ============================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret text DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_role text DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS strikes integer NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at timestamptz;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS education text DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS workplace text DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS city text DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS hometown text DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS featured_post_id bigint;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notif_prefs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS ad_personalized boolean NOT NULL DEFAULT true;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS feeling text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS checkin text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS bg_color text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS captions text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS publish_state text NOT NULL DEFAULT 'published';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS scheduled_at timestamptz;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS spam_flag boolean NOT NULL DEFAULT false;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS parent_id bigint;
ALTER TABLE stories ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'public';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS title text DEFAULT '';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS is_group boolean NOT NULL DEFAULT false;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS disappearing_seconds integer NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_url text DEFAULT '';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id bigint;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS unsent boolean NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE groups_tbl ADD COLUMN IF NOT EXISTS privacy_level text NOT NULL DEFAULT 'public';
ALTER TABLE groups_tbl ADD COLUMN IF NOT EXISTS rules text DEFAULT '';
ALTER TABLE groups_tbl ADD COLUMN IF NOT EXISTS announcement text DEFAULT '';
ALTER TABLE groups_tbl ADD COLUMN IF NOT EXISTS approval_required boolean NOT NULL DEFAULT false;
ALTER TABLE pages ADD COLUMN IF NOT EXISTS username text DEFAULT '';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS impressions bigint NOT NULL DEFAULT 0;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS clicks bigint NOT NULL DEFAULT 0;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS login_activity(id bigserial PRIMARY KEY,user_id bigint,ip text DEFAULT '',user_agent text DEFAULT '',success boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS close_friends(user_id bigint NOT NULL,friend_id bigint NOT NULL,PRIMARY KEY(user_id,friend_id));
CREATE TABLE IF NOT EXISTS polls(post_id bigint PRIMARY KEY,question text NOT NULL);
CREATE TABLE IF NOT EXISTS poll_options(id bigserial PRIMARY KEY,post_id bigint NOT NULL,text text NOT NULL);
CREATE TABLE IF NOT EXISTS poll_votes(post_id bigint NOT NULL,option_id bigint NOT NULL,user_id bigint NOT NULL,PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS hidden_posts(user_id bigint NOT NULL,post_id bigint NOT NULL,PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS snoozed_authors(user_id bigint NOT NULL,author_id bigint NOT NULL,until timestamptz NOT NULL,PRIMARY KEY(user_id,author_id));
CREATE TABLE IF NOT EXISTS comment_reactions(comment_id bigint NOT NULL,user_id bigint NOT NULL,type text NOT NULL DEFAULT 'like',PRIMARY KEY(comment_id,user_id));
CREATE TABLE IF NOT EXISTS story_views(story_id bigint NOT NULL,user_id bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(story_id,user_id));
CREATE TABLE IF NOT EXISTS story_reactions(story_id bigint NOT NULL,user_id bigint NOT NULL,type text NOT NULL,PRIMARY KEY(story_id,user_id));
CREATE TABLE IF NOT EXISTS highlights(id bigserial PRIMARY KEY,user_id bigint NOT NULL,title text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS highlight_stories(highlight_id bigint NOT NULL,story_id bigint NOT NULL,PRIMARY KEY(highlight_id,story_id));
CREATE TABLE IF NOT EXISTS watch_history(user_id bigint NOT NULL,post_id bigint NOT NULL,progress double precision NOT NULL DEFAULT 0,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS playlists(id bigserial PRIMARY KEY,user_id bigint NOT NULL,name text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS playlist_items(playlist_id bigint NOT NULL,post_id bigint NOT NULL,PRIMARY KEY(playlist_id,post_id));
CREATE TABLE IF NOT EXISTS message_reactions(message_id bigint NOT NULL,user_id bigint NOT NULL,type text NOT NULL,PRIMARY KEY(message_id,user_id));
CREATE TABLE IF NOT EXISTS restricted_users(user_id bigint NOT NULL,restricted_id bigint NOT NULL,PRIMARY KEY(user_id,restricted_id));
CREATE TABLE IF NOT EXISTS group_join_requests(group_id bigint NOT NULL,user_id bigint NOT NULL,status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS group_invites(id bigserial PRIMARY KEY,group_id bigint NOT NULL,inviter_id bigint NOT NULL,invitee_id bigint NOT NULL,status text NOT NULL DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS page_roles(page_id bigint NOT NULL,user_id bigint NOT NULL,role text NOT NULL DEFAULT 'editor',PRIMARY KEY(page_id,user_id));
CREATE TABLE IF NOT EXISTS product_favorites(user_id bigint NOT NULL,product_id bigint NOT NULL,PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS cart_items(user_id bigint NOT NULL,product_id bigint NOT NULL,qty integer NOT NULL DEFAULT 1,PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS product_reviews(id bigserial PRIMARY KEY,product_id bigint NOT NULL,user_id bigint NOT NULL,rating integer NOT NULL,body text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(product_id,user_id));
CREATE TABLE IF NOT EXISTS event_invites(event_id bigint NOT NULL,inviter_id bigint NOT NULL,invitee_id bigint NOT NULL,PRIMARY KEY(event_id,invitee_id));
CREATE TABLE IF NOT EXISTS event_comments(id bigserial PRIMARY KEY,event_id bigint NOT NULL,user_id bigint NOT NULL,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS event_reminders(event_id bigint NOT NULL,user_id bigint NOT NULL,PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS saved_collections(id bigserial PRIMARY KEY,user_id bigint NOT NULL,name text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS collection_items(collection_id bigint NOT NULL,post_id bigint NOT NULL,PRIMARY KEY(collection_id,post_id));
CREATE TABLE IF NOT EXISTS search_history(id bigserial PRIMARY KEY,user_id bigint NOT NULL,term text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS verification_requests(id bigserial PRIMARY KEY,user_id bigint NOT NULL,note text DEFAULT '',status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS business_members(id bigserial PRIMARY KEY,business_id bigint,owner_id bigint NOT NULL,user_id bigint NOT NULL,role text NOT NULL DEFAULT 'member',UNIQUE(owner_id,user_id));
CREATE TABLE IF NOT EXISTS strikes_log(id bigserial PRIMARY KEY,user_id bigint NOT NULL,admin_id bigint,reason text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());

-- ============================================================================
-- Phase 4 additions (mirror of SQLite migration in server/db.mjs)
-- ============================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS active_sub_profile_id bigint;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS dob date;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender text DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_notif_prefs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS active_sub_profile_id bigint;
ALTER TABLE stories ADD COLUMN IF NOT EXISTS bg_color text DEFAULT '';
ALTER TABLE stories ADD COLUMN IF NOT EXISTS sticker text DEFAULT '';
ALTER TABLE stories ADD COLUMN IF NOT EXISTS question text DEFAULT '';
ALTER TABLE stories ADD COLUMN IF NOT EXISTS music_label text DEFAULT '';
ALTER TABLE stories ADD COLUMN IF NOT EXISTS poll_options jsonb;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS quality_urls jsonb NOT NULL DEFAULT '{}';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS caption_vtt_url text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS trim_start double precision;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS trim_end double precision;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS cover_url text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS remix_of_id bigint;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS media_urls jsonb NOT NULL DEFAULT '[]';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS link_url text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS link_title text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS link_description text DEFAULT '';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS link_image text DEFAULT '';
ALTER TABLE comments ADD COLUMN IF NOT EXISTS media_url text DEFAULT '';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'text';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_name text DEFAULT '';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_size bigint NOT NULL DEFAULT 0;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS request_status text NOT NULL DEFAULT 'accepted';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS requester_id bigint;
ALTER TABLE products ADD COLUMN IF NOT EXISTS video_url text DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN IF NOT EXISTS shop_name text DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'pending';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS placement text DEFAULT 'feed';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS carousel_urls jsonb NOT NULL DEFAULT '[]';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_age_min integer;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_age_max integer;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_gender text DEFAULT '';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_location text DEFAULT '';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_interests text DEFAULT '';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS daily_budget numeric NOT NULL DEFAULT 0;
ALTER TABLE creator_accounts ADD COLUMN IF NOT EXISTS tax_info text DEFAULT '';
ALTER TABLE creator_accounts ADD COLUMN IF NOT EXISTS kyc_status text NOT NULL DEFAULT 'not_submitted';
CREATE TABLE IF NOT EXISTS recovery_codes(id bigserial PRIMARY KEY,user_id bigint NOT NULL,code_hash text NOT NULL,used_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS email_verify_tokens(id bigserial PRIMARY KEY,user_id bigint NOT NULL,token_hash text NOT NULL,expires_at timestamptz NOT NULL,used_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS trusted_devices(id bigserial PRIMARY KEY,user_id bigint NOT NULL,label text DEFAULT '',user_agent text DEFAULT '',ip text DEFAULT '',trusted boolean NOT NULL DEFAULT false,revoked boolean NOT NULL DEFAULT false,last_seen_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sub_profiles(id bigserial PRIMARY KEY,user_id bigint NOT NULL,name text NOT NULL,bio text DEFAULT '',avatar_url text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS story_poll_votes(story_id bigint NOT NULL,user_id bigint NOT NULL,option_index integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(story_id,user_id));
CREATE TABLE IF NOT EXISTS channel_subscriptions(subscriber_id bigint NOT NULL,channel_user_id bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(subscriber_id,channel_user_id));
CREATE TABLE IF NOT EXISTS live_sessions(id bigserial PRIMARY KEY,host_id bigint NOT NULL,title text NOT NULL,status text NOT NULL DEFAULT 'live',created_at timestamptz NOT NULL DEFAULT now(),ended_at timestamptz);
CREATE TABLE IF NOT EXISTS live_viewers(live_id bigint NOT NULL,user_id bigint NOT NULL,joined_at timestamptz NOT NULL DEFAULT now(),left_at timestamptz,PRIMARY KEY(live_id,user_id));
CREATE TABLE IF NOT EXISTS live_chat(id bigserial PRIMARY KEY,live_id bigint NOT NULL,user_id bigint NOT NULL,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS refund_requests(id bigserial PRIMARY KEY,order_id bigint NOT NULL,buyer_id bigint NOT NULL,reason text DEFAULT '',status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS push_subscriptions(id bigserial PRIMARY KEY,user_id bigint NOT NULL,endpoint text NOT NULL,keys_json jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,endpoint));
CREATE TABLE IF NOT EXISTS app_settings(key text PRIMARY KEY,value text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS favorites(user_id bigint NOT NULL,type text NOT NULL,ref_id bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,type,ref_id));
CREATE TABLE IF NOT EXISTS fundraisers(id bigserial PRIMARY KEY,owner_id bigint NOT NULL,title text NOT NULL,goal numeric NOT NULL DEFAULT 0,description text DEFAULT '',currency text NOT NULL DEFAULT 'BDT',status text NOT NULL DEFAULT 'active',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS donations_intent(id bigserial PRIMARY KEY,fundraiser_id bigint NOT NULL,donor_id bigint NOT NULL,amount numeric NOT NULL,status text NOT NULL DEFAULT 'config_required',created_at timestamptz NOT NULL DEFAULT now());

-- Phase 5 additions
ALTER TABLE posts ADD COLUMN IF NOT EXISTS age_gate integer NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS comment_approval integer NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS cross_post_of bigint;
ALTER TABLE live_chat ADD COLUMN IF NOT EXISTS pinned integer NOT NULL DEFAULT 0;
ALTER TABLE live_chat ADD COLUMN IF NOT EXISTS deleted integer NOT NULL DEFAULT 0;
ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS slow_mode_seconds integer NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS a11y_font_size text NOT NULL DEFAULT 'normal';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS a11y_reduce_motion integer NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS a11y_high_contrast integer NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS a11y_data_saver integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS blood_donors(user_id bigint PRIMARY KEY,blood_group text NOT NULL,area text DEFAULT '',phone text DEFAULT '',available integer NOT NULL DEFAULT 1,note text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS jobs(id bigserial PRIMARY KEY,poster_id bigint NOT NULL,title text NOT NULL,company text DEFAULT '',location text DEFAULT '',type text DEFAULT '',description text DEFAULT '',salary text DEFAULT '',status text NOT NULL DEFAULT 'active',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS job_applications(id bigserial PRIMARY KEY,job_id bigint NOT NULL,user_id bigint NOT NULL,message text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(job_id,user_id));
CREATE TABLE IF NOT EXISTS business_directory(id bigserial PRIMARY KEY,owner_id bigint NOT NULL,name text NOT NULL,category text DEFAULT '',area text DEFAULT '',phone text DEFAULT '',description text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS directory_reviews(id bigserial PRIMARY KEY,business_id bigint NOT NULL,user_id bigint NOT NULL,rating integer NOT NULL,body text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(business_id,user_id));
CREATE TABLE IF NOT EXISTS calls(id bigserial PRIMARY KEY,caller_id bigint NOT NULL,callee_id bigint NOT NULL,kind text NOT NULL DEFAULT 'audio',status text NOT NULL DEFAULT 'ringing',created_at timestamptz NOT NULL DEFAULT now(),answered_at timestamptz,ended_at timestamptz,duration_sec integer NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS call_signals(id bigserial PRIMARY KEY,call_id bigint NOT NULL,from_id bigint NOT NULL,type text NOT NULL,data text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS live_reactions(id bigserial PRIMARY KEY,live_id bigint NOT NULL,user_id bigint NOT NULL,reaction text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS scheduled_lives(id bigserial PRIMARY KEY,host_id bigint NOT NULL,title text NOT NULL,scheduled_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS business_customers(id bigserial PRIMARY KEY,owner_id bigint NOT NULL,user_id bigint,name text NOT NULL,label text DEFAULT '',note text DEFAULT '',phone text DEFAULT '',email text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS blocked_keywords(id bigserial PRIMARY KEY,user_id bigint NOT NULL,keyword text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,keyword));
CREATE TABLE IF NOT EXISTS login_failures(id bigserial PRIMARY KEY,email text NOT NULL,ip text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS captcha_challenges(id bigserial PRIMARY KEY,email text DEFAULT '',ip text DEFAULT '',question text NOT NULL,answer_hash text NOT NULL,expires_at timestamptz NOT NULL,used integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());

-- Phase 6 additions
CREATE TABLE IF NOT EXISTS audio_rooms(id bigserial PRIMARY KEY,host_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,topic text DEFAULT '',status text NOT NULL DEFAULT 'open',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audio_room_members(room_id bigint NOT NULL REFERENCES audio_rooms(id) ON DELETE CASCADE,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,role text NOT NULL DEFAULT 'listener' CHECK(role IN ('speaker','listener')),hand_raised bigint NOT NULL DEFAULT 0,joined_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(room_id,user_id));
CREATE TABLE IF NOT EXISTS audio_room_chat(id bigserial PRIMARY KEY,room_id bigint NOT NULL REFERENCES audio_rooms(id) ON DELETE CASCADE,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS podcasts(id bigserial PRIMARY KEY,author_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,series text DEFAULT '',description text DEFAULT '',audio_url text NOT NULL,plays bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS podcast_subscriptions(user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,series text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,series));
CREATE TABLE IF NOT EXISTS channels(id bigserial PRIMARY KEY,name text NOT NULL,type text NOT NULL CHECK(type IN ('tv','radio')),kind text NOT NULL DEFAULT 'link' CHECK(kind IN ('embed','stream','link')),url text NOT NULL,logo_text text DEFAULT '',seeded bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS channel_favorites(user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,channel_id bigint NOT NULL REFERENCES channels(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,channel_id));
CREATE TABLE IF NOT EXISTS books(id bigserial PRIMARY KEY,slug text NOT NULL UNIQUE,title text NOT NULL,cat text DEFAULT '',icon text DEFAULT '',scene text DEFAULT '',colors text DEFAULT '[]',description text DEFAULT '',chapter_count bigint NOT NULL DEFAULT 0,sort bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS book_chapters(id bigserial PRIMARY KEY,book_id bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,idx bigint NOT NULL,title text NOT NULL,text text NOT NULL,UNIQUE(book_id,idx));
CREATE TABLE IF NOT EXISTS book_progress(user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,book_id bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,chapter_idx bigint NOT NULL DEFAULT 0,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,book_id));
CREATE TABLE IF NOT EXISTS tips(id bigserial PRIMARY KEY,code text NOT NULL UNIQUE,title text NOT NULL,details text NOT NULL,contact text DEFAULT '',ip_hash text DEFAULT '',status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','seen','investigating','published','closed')),note text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS reporter_applications(id bigserial PRIMARY KEY,user_id bigint NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,area text DEFAULT '',experience text DEFAULT '',status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),created_at timestamptz NOT NULL DEFAULT now(),decided_at text DEFAULT '',decided_by bigint);
CREATE TABLE IF NOT EXISTS news_submissions(id bigserial PRIMARY KEY,reporter_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,headline text NOT NULL,category text DEFAULT '',place text DEFAULT '',details text NOT NULL,image_url text DEFAULT '',status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),note text DEFAULT '',post_id bigint,created_at timestamptz NOT NULL DEFAULT now(),decided_at text DEFAULT '',decided_by bigint);
CREATE TABLE IF NOT EXISTS qa_questions(id bigserial PRIMARY KEY,author_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,body text DEFAULT '',accepted_answer_id bigint,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS qa_answers(id bigserial PRIMARY KEY,question_id bigint NOT NULL REFERENCES qa_questions(id) ON DELETE CASCADE,author_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS qa_votes(user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,target_type text NOT NULL CHECK(target_type IN ('question','answer')),target_id bigint NOT NULL,dir bigint NOT NULL CHECK(dir IN (1,-1)),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,target_type,target_id));
CREATE TABLE IF NOT EXISTS forum_categories(id bigserial PRIMARY KEY,name text NOT NULL UNIQUE,sort bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS forum_threads(id bigserial PRIMARY KEY,category_id bigint NOT NULL REFERENCES forum_categories(id) ON DELETE CASCADE,author_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,body text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS forum_replies(id bigserial PRIMARY KEY,thread_id bigint NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,author_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS agri_prices(id bigserial PRIMARY KEY,item text NOT NULL,market text NOT NULL,price numeric NOT NULL,unit text DEFAULT '',date text NOT NULL,source text NOT NULL DEFAULT 'ব্যবহারকারী জমা',submitted_by bigint REFERENCES users(id) ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS schedules(id bigserial PRIMARY KEY,type text NOT NULL CHECK(type IN ('bus','ferry')),route text DEFAULT '',from_place text DEFAULT '',to_place text DEFAULT '',time text DEFAULT '',days text DEFAULT '',note text DEFAULT '',created_by bigint,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS calendar_events(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,date text NOT NULL,time text DEFAULT '',note text DEFAULT '',remind bigint NOT NULL DEFAULT 0,reminded_date text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS notes(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text DEFAULT '',body text DEFAULT '',pinned bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS quiz_sets(id bigserial PRIMARY KEY,title text NOT NULL,created_by bigint,seeded bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS quiz_questions(id bigserial PRIMARY KEY,set_id bigint NOT NULL REFERENCES quiz_sets(id) ON DELETE CASCADE,idx bigint NOT NULL,q text NOT NULL,options text NOT NULL,answer bigint NOT NULL,UNIQUE(set_id,idx));
CREATE TABLE IF NOT EXISTS quiz_attempts(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,set_id bigint NOT NULL REFERENCES quiz_sets(id) ON DELETE CASCADE,score bigint NOT NULL,total bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now());

-- Phase 7 additions
CREATE TABLE IF NOT EXISTS courses(id bigserial PRIMARY KEY,teacher_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,description text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS course_lessons(id bigserial PRIMARY KEY,course_id bigint NOT NULL REFERENCES courses(id) ON DELETE CASCADE,idx bigint NOT NULL DEFAULT 0,title text NOT NULL,body text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS course_progress(user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,course_id bigint NOT NULL REFERENCES courses(id) ON DELETE CASCADE,lesson_id bigint NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,done bigint NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,lesson_id));
CREATE TABLE IF NOT EXISTS appointments(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,type text NOT NULL CHECK(type IN ('doctor','legal')),provider_name text NOT NULL,phone text DEFAULT '',date text NOT NULL,time text DEFAULT '',note text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS tuition_posts(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,role text NOT NULL CHECK(role IN ('teacher','student')),subject text NOT NULL,area text DEFAULT '',contact text DEFAULT '',details text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS food_shops(id bigserial PRIMARY KEY,owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,name text NOT NULL,area text DEFAULT '',phone text DEFAULT '',description text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS food_menu(id bigserial PRIMARY KEY,shop_id bigint NOT NULL REFERENCES food_shops(id) ON DELETE CASCADE,item text NOT NULL,price numeric NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS food_orders(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,shop_id bigint NOT NULL REFERENCES food_shops(id) ON DELETE CASCADE,items text NOT NULL,note text DEFAULT '',phone text DEFAULT '',status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotels(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,name text NOT NULL,area text DEFAULT '',phone text DEFAULT '',price_note text DEFAULT '',description text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS lost_found(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind text NOT NULL CHECK(kind IN ('lost','found')),title text NOT NULL,area text DEFAULT '',contact text DEFAULT '',details text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS classifieds(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,category text DEFAULT '',title text NOT NULL,price numeric NOT NULL DEFAULT 0,area text DEFAULT '',contact text DEFAULT '',details text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS volunteers(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,name text NOT NULL,area text DEFAULT '',skills text DEFAULT '',contact text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS places(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,cat text NOT NULL DEFAULT 'other' CHECK(cat IN ('mosque','hospital','school','market','other')),name text NOT NULL,area text DEFAULT '',address text DEFAULT '',lat numeric,lng numeric,phone text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS expenses(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,amount numeric NOT NULL,category text DEFAULT '',date text NOT NULL,kind text NOT NULL DEFAULT 'expense' CHECK(kind IN ('expense','income')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS savings_goals(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title text NOT NULL,target numeric NOT NULL,saved numeric NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS factchecks(id bigserial PRIMARY KEY,submitter_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,claim text NOT NULL,link text DEFAULT '',verdict text NOT NULL DEFAULT 'যাচাই চলছে',explanation text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS translations(id bigserial PRIMARY KEY,text_hash text NOT NULL,target text NOT NULL,translated text NOT NULL,source text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(text_hash,target));

-- Phase 8 additions
CREATE TABLE IF NOT EXISTS sports_matches(id bigserial PRIMARY KEY,created_by bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,sport TEXT NOT NULL CHECK(sport IN ('cricket','football')),home TEXT NOT NULL,away TEXT NOT NULL,venue TEXT DEFAULT '',starts_at TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','live','finished')),home_score bigint,away_score bigint,note TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sports_favorites(user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,team TEXT NOT NULL DEFAULT '',updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sports_predictions(match_id bigint NOT NULL REFERENCES sports_matches(id) ON DELETE CASCADE,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,choice TEXT NOT NULL CHECK(choice IN ('home','draw','away')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(match_id,user_id));
CREATE TABLE IF NOT EXISTS mosques(id bigserial PRIMARY KEY,submitted_by bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',address TEXT DEFAULT '',imam TEXT DEFAULT '',phone TEXT DEFAULT '',fajr TEXT DEFAULT '',dhuhr TEXT DEFAULT '',asr TEXT DEFAULT '',maghrib TEXT DEFAULT '',isha TEXT DEFAULT '',jumuah TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS emergency_contacts(id bigserial PRIMARY KEY,submitted_by bigint REFERENCES users(id) ON DELETE SET NULL,cat TEXT DEFAULT '',name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT NOT NULL,note TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',seeded bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS property_listings(id bigserial PRIMARY KEY,owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,cat TEXT NOT NULL CHECK(cat IN ('rent','land','vehicle')),title TEXT NOT NULL,price numeric NOT NULL DEFAULT 0,area TEXT DEFAULT '',address TEXT DEFAULT '',contact TEXT DEFAULT '',details TEXT DEFAULT '',image_url TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS biodata(id bigserial PRIMARY KEY,user_id bigint NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,gender TEXT DEFAULT '',marital_status TEXT DEFAULT '',education TEXT DEFAULT '',profession TEXT DEFAULT '',area TEXT DEFAULT '',height TEXT DEFAULT '',religion TEXT DEFAULT '',about TEXT DEFAULT '',phone TEXT DEFAULT '',photo_url TEXT DEFAULT '',partner_expectation TEXT DEFAULT '',show_phone bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS biodata_interests(id bigserial PRIMARY KEY,from_user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,to_biodata_id bigint NOT NULL REFERENCES biodata(id) ON DELETE CASCADE,to_user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(from_user_id,to_biodata_id));
CREATE TABLE IF NOT EXISTS boat_info(id bigserial PRIMARY KEY,created_by bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,route TEXT NOT NULL,details TEXT DEFAULT '',time TEXT DEFAULT '',note TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS travel_places(id bigserial PRIMARY KEY,submitted_by bigint REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL,area TEXT DEFAULT '',cat TEXT DEFAULT '',description TEXT DEFAULT '',image_url TEXT DEFAULT '',seeded bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS travel_reviews(id bigserial PRIMARY KEY,place_id bigint NOT NULL REFERENCES travel_places(id) ON DELETE CASCADE,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,rating bigint NOT NULL CHECK(rating BETWEEN 1 AND 5),body TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(place_id,user_id));
CREATE TABLE IF NOT EXISTS travel_itineraries(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,days bigint NOT NULL DEFAULT 1,plan TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS org_directory(id bigserial PRIMARY KEY,submitted_by bigint REFERENCES users(id) ON DELETE SET NULL,kind TEXT NOT NULL CHECK(kind IN ('ngo','union','helpline')),name TEXT NOT NULL,area TEXT DEFAULT '',services TEXT DEFAULT '',contact TEXT DEFAULT '',address TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',seeded bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS contests(id bigserial PRIMARY KEY,created_by bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('photo','talent')),description TEXT DEFAULT '',deadline TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS contest_entries(id bigserial PRIMARY KEY,contest_id bigint NOT NULL REFERENCES contests(id) ON DELETE CASCADE,owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT DEFAULT '',image_url TEXT DEFAULT '',video_url TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS contest_votes(contest_id bigint NOT NULL REFERENCES contests(id) ON DELETE CASCADE,entry_id bigint NOT NULL REFERENCES contest_entries(id) ON DELETE CASCADE,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(contest_id,user_id));
CREATE TABLE IF NOT EXISTS music_tracks(id bigserial PRIMARY KEY,owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,artist TEXT DEFAULT '',audio_url TEXT NOT NULL,plays bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS music_playlists(id bigserial PRIMARY KEY,owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS music_playlist_tracks(playlist_id bigint NOT NULL REFERENCES music_playlists(id) ON DELETE CASCADE,track_id bigint NOT NULL REFERENCES music_tracks(id) ON DELETE CASCADE,added_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(playlist_id,track_id));
CREATE TABLE IF NOT EXISTS documents(id bigserial PRIMARY KEY,owner_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS document_shares(id bigserial PRIMARY KEY,document_id bigint NOT NULL REFERENCES documents(id) ON DELETE CASCADE,from_user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,to_user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(document_id,to_user_id));
CREATE TABLE IF NOT EXISTS user_cvs(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS saved_creations(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('poster','drawing','idcard','passport')),title TEXT DEFAULT '',image_url TEXT DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());

-- Phase 9 additions
CREATE TABLE IF NOT EXISTS pos_products(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,stock INTEGER NOT NULL DEFAULT 0,unit TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS pos_customers(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL DEFAULT '',phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS pos_sales(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,customer_id INTEGER REFERENCES pos_customers(id) ON DELETE SET NULL,customer_name TEXT DEFAULT '',customer_phone TEXT DEFAULT '',total REAL NOT NULL DEFAULT 0,paid REAL NOT NULL DEFAULT 0,due REAL NOT NULL DEFAULT 0,items TEXT NOT NULL DEFAULT '[]',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS pos_sale_items(id SERIAL PRIMARY KEY,sale_id INTEGER NOT NULL REFERENCES pos_sales(id) ON DELETE CASCADE,product_id INTEGER REFERENCES pos_products(id) ON DELETE SET NULL,name TEXT NOT NULL DEFAULT '',price REAL NOT NULL DEFAULT 0,qty INTEGER NOT NULL DEFAULT 1,line_total REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS delivery_riders(id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,area TEXT DEFAULT '',phone TEXT DEFAULT '',vehicle TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS delivery_orders(id SERIAL PRIMARY KEY,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,rider_id INTEGER REFERENCES delivery_riders(id) ON DELETE SET NULL,tracking_code TEXT NOT NULL UNIQUE,title TEXT NOT NULL,from_area TEXT DEFAULT '',to_area TEXT DEFAULT '',receiver_name TEXT DEFAULT '',receiver_phone TEXT DEFAULT '',charge REAL NOT NULL DEFAULT 0,note TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','assigned','picked','on-way','delivered','cancelled')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS home_service_providers(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,cat TEXT DEFAULT '',area TEXT DEFAULT '',phone TEXT DEFAULT '',details TEXT DEFAULT '',rate REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS home_service_bookings(id SERIAL PRIMARY KEY,provider_id INTEGER NOT NULL REFERENCES home_service_providers(id) ON DELETE CASCADE,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT DEFAULT '',details TEXT DEFAULT '',address TEXT DEFAULT '',phone TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','completed','cancelled')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS home_service_reviews(id SERIAL PRIMARY KEY,booking_id INTEGER NOT NULL UNIQUE REFERENCES home_service_bookings(id) ON DELETE CASCADE,provider_id INTEGER NOT NULL REFERENCES home_service_providers(id) ON DELETE CASCADE,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),text TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS freelance_gigs(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,cat TEXT DEFAULT '',budget REAL NOT NULL DEFAULT 0,deadline TEXT DEFAULT '',details TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','assigned','submitted','completed','cancelled')),assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,submission_note TEXT DEFAULT '',submission_link TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS freelance_proposals(id SERIAL PRIMARY KEY,gig_id INTEGER NOT NULL REFERENCES freelance_gigs(id) ON DELETE CASCADE,freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,price REAL NOT NULL DEFAULT 0,days INTEGER NOT NULL DEFAULT 1,message TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(gig_id,freelancer_id));
CREATE TABLE IF NOT EXISTS school_institutions(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,kind TEXT NOT NULL DEFAULT 'school' CHECK(kind IN ('school','madrasa','coaching')),area TEXT DEFAULT '',details TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS school_classes(id SERIAL PRIMARY KEY,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,name TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS school_students(id SERIAL PRIMARY KEY,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,class_id INTEGER REFERENCES school_classes(id) ON DELETE SET NULL,name TEXT NOT NULL,roll TEXT DEFAULT '',guardian_phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS school_attendance(id SERIAL PRIMARY KEY,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,date TEXT NOT NULL,present INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(student_id,date));
CREATE TABLE IF NOT EXISTS school_results(id SERIAL PRIMARY KEY,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,exam TEXT DEFAULT '',subject TEXT DEFAULT '',marks REAL NOT NULL DEFAULT 0,total REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS school_fees(id SERIAL PRIMARY KEY,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,month TEXT DEFAULT '',amount REAL NOT NULL DEFAULT 0,paid REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS mcq_exams(id SERIAL PRIMARY KEY,creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,subject TEXT DEFAULT '',duration_min INTEGER NOT NULL DEFAULT 10,one_attempt INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS mcq_questions(id SERIAL PRIMARY KEY,exam_id INTEGER NOT NULL REFERENCES mcq_exams(id) ON DELETE CASCADE,idx INTEGER NOT NULL,q TEXT NOT NULL,options TEXT NOT NULL,answer_index INTEGER NOT NULL,UNIQUE(exam_id,idx));
CREATE TABLE IF NOT EXISTS mcq_attempts(id SERIAL PRIMARY KEY,exam_id INTEGER NOT NULL REFERENCES mcq_exams(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,started_at TEXT NOT NULL,deadline TEXT NOT NULL,submitted_at TEXT DEFAULT '',answers TEXT DEFAULT '[]',score INTEGER,total INTEGER NOT NULL DEFAULT 0,percent REAL,timed_out INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tournaments(id SERIAL PRIMARY KEY,creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,sport TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tournament_teams(id SERIAL PRIMARY KEY,tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,name TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tournament_fixtures(id SERIAL PRIMARY KEY,tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,home_team_id INTEGER NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,away_team_id INTEGER NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,date TEXT DEFAULT '',home_score INTEGER,away_score INTEGER,status TEXT NOT NULL DEFAULT 'scheduled',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS board_games(id SERIAL PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('chess','ludo')),creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,opponent_id INTEGER REFERENCES users(id) ON DELETE SET NULL,vs_computer INTEGER NOT NULL DEFAULT 1,state TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','finished')),winner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,turn_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS watch_rooms(id SERIAL PRIMARY KEY,host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,video_url TEXT DEFAULT '',post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,playing INTEGER NOT NULL DEFAULT 0,position REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS watch_room_members(room_id INTEGER NOT NULL REFERENCES watch_rooms(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(room_id,user_id));
CREATE TABLE IF NOT EXISTS watch_room_chat(id SERIAL PRIMARY KEY,room_id INTEGER NOT NULL REFERENCES watch_rooms(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,text TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS invitations(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,kind TEXT NOT NULL DEFAULT 'occasion' CHECK(kind IN ('wedding','occasion')),title TEXT NOT NULL,host_names TEXT DEFAULT '',date TEXT DEFAULT '',venue TEXT DEFAULT '',details TEXT DEFAULT '',template TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS invitation_rsvps(id SERIAL PRIMARY KEY,invitation_id INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,name TEXT NOT NULL,attending INTEGER NOT NULL DEFAULT 1,guests INTEGER NOT NULL DEFAULT 0,phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS certificates(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,verify_code TEXT NOT NULL UNIQUE,recipient TEXT NOT NULL,course TEXT DEFAULT '',date TEXT DEFAULT '',issuer TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS health_medicines(id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,dose TEXT DEFAULT '',times TEXT DEFAULT '',note TEXT DEFAULT '',last_taken_at TEXT DEFAULT '',taken_count INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS health_children(id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,birthdate TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS health_vaccinations(id SERIAL PRIMARY KEY,child_id INTEGER NOT NULL REFERENCES health_children(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,age_label TEXT DEFAULT '',days INTEGER NOT NULL DEFAULT 0,due_date TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,done_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS vault_files(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,category TEXT DEFAULT '',expiry_date TEXT DEFAULT '',file_name TEXT DEFAULT '',mime TEXT DEFAULT '',size INTEGER NOT NULL DEFAULT 0,data_url TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS agri_questions(id SERIAL PRIMARY KEY,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',cat TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS agri_answers(id SERIAL PRIMARY KEY,question_id INTEGER NOT NULL REFERENCES agri_questions(id) ON DELETE CASCADE,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS gold_prices(id SERIAL PRIMARY KEY,entered_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,price_per_bhori REAL NOT NULL,date TEXT NOT NULL,source TEXT NOT NULL DEFAULT 'ম্যানুয়াল এন্ট্রি',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS vehicle_docs(id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,vehicle TEXT NOT NULL,doc_type TEXT DEFAULT '',expiry_date TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS family_members(id SERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,relation TEXT DEFAULT '',birth_year INTEGER,note TEXT DEFAULT '',parent_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,spouse_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS villages(id SERIAL PRIMARY KEY,submitted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,upazila TEXT DEFAULT '',district TEXT DEFAULT '',details TEXT DEFAULT '',notable TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

-- Phase 10 additions
CREATE TABLE IF NOT EXISTS greeting_cards(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'general',recipient TEXT DEFAULT '',message TEXT DEFAULT '',template TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS scan_records(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'document' CHECK(kind IN ('document','qr','barcode')),code TEXT DEFAULT '',title TEXT DEFAULT '',image_url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sheets10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT 'নতুন শিট',cells TEXT NOT NULL DEFAULT '{}',share_code TEXT UNIQUE,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS forms10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',fields TEXT NOT NULL DEFAULT '[]',code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS form10_responses(id BIGSERIAL PRIMARY KEY,form_id INTEGER NOT NULL REFERENCES forms10(id) ON DELETE CASCADE,answers TEXT NOT NULL DEFAULT '{}',ip_hash TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS petitions10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',target TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS petition10_signatures(petition_id INTEGER NOT NULL REFERENCES petitions10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT now(),PRIMARY KEY(petition_id,user_id));
CREATE TABLE IF NOT EXISTS todo10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,due_date TEXT DEFAULT '',priority TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS habits10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS habit10_checks(habit_id INTEGER NOT NULL REFERENCES habits10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT now(),PRIMARY KEY(habit_id,date));
CREATE TABLE IF NOT EXISTS pomodoro10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,minutes INTEGER NOT NULL DEFAULT 25,label TEXT DEFAULT '',date TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS fitness10_entries(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('water','sleep','mood','weight')),value REAL NOT NULL DEFAULT 0,note TEXT DEFAULT '',date TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ledgers10(id BIGSERIAL PRIMARY KEY,treasurer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'society' CHECK(kind IN ('mosque','club','society')),name TEXT NOT NULL,description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ledger10_members(ledger_id INTEGER NOT NULL REFERENCES ledgers10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL DEFAULT now(),PRIMARY KEY(ledger_id,user_id));
CREATE TABLE IF NOT EXISTS ledger10_entries(id BIGSERIAL PRIMARY KEY,ledger_id INTEGER NOT NULL REFERENCES ledgers10(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('income','expense')),amount REAL NOT NULL,category TEXT DEFAULT '',note TEXT DEFAULT '',date TEXT NOT NULL DEFAULT '',created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ledger10_dues(id BIGSERIAL PRIMARY KEY,ledger_id INTEGER NOT NULL REFERENCES ledgers10(id) ON DELETE CASCADE,member_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,amount REAL NOT NULL DEFAULT 0,month TEXT DEFAULT '',paid INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hr10_employees(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,position TEXT DEFAULT '',phone TEXT DEFAULT '',email TEXT DEFAULT '',salary REAL NOT NULL DEFAULT 0,joined_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hr10_attendance(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,employee_id INTEGER NOT NULL REFERENCES hr10_employees(id) ON DELETE CASCADE,date TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'present',created_at TEXT NOT NULL DEFAULT now(),UNIQUE(employee_id,date));
CREATE TABLE IF NOT EXISTS hr10_salaries(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,employee_id INTEGER NOT NULL REFERENCES hr10_employees(id) ON DELETE CASCADE,month TEXT NOT NULL,amount REAL NOT NULL DEFAULT 0,paid INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now(),UNIQUE(employee_id,month));
CREATE TABLE IF NOT EXISTS crm10_contacts(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,phone TEXT DEFAULT '',email TEXT DEFAULT '',note TEXT DEFAULT '',follow_up TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'new',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS auctions10(id BIGSERIAL PRIMARY KEY,seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',image_url TEXT DEFAULT '',start_price REAL NOT NULL DEFAULT 0,min_increment REAL NOT NULL DEFAULT 1,ends_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS auction10_bids(id BIGSERIAL PRIMARY KEY,auction_id INTEGER NOT NULL REFERENCES auctions10(id) ON DELETE CASCADE,bidder_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,amount REAL NOT NULL,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS groupbuy10(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',image_url TEXT DEFAULT '',price REAL NOT NULL DEFAULT 0,target_count INTEGER NOT NULL DEFAULT 1,ends_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS groupbuy10_joins(groupbuy_id INTEGER NOT NULL REFERENCES groupbuy10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT now(),PRIMARY KEY(groupbuy_id,user_id));
CREATE TABLE IF NOT EXISTS coupons10(id BIGSERIAL PRIMARY KEY,shop_owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,title TEXT NOT NULL,shop_name TEXT DEFAULT '',discount TEXT DEFAULT '',expires_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS coupon10_redemptions(id BIGSERIAL PRIMARY KEY,coupon_id INTEGER NOT NULL REFERENCES coupons10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT now(),UNIQUE(coupon_id,user_id));
CREATE TABLE IF NOT EXISTS referral10_codes(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,points INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS referral10_uses(invitee_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS loyalty10_shops(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,shop_name TEXT NOT NULL,reward TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS loyalty10_cards(id BIGSERIAL PRIMARY KEY,shop_id INTEGER NOT NULL REFERENCES loyalty10_shops(id) ON DELETE CASCADE,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,stamps INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now(),UNIQUE(shop_id,customer_id));
CREATE TABLE IF NOT EXISTS ebooks10(id BIGSERIAL PRIMARY KEY,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',cover_url TEXT DEFAULT '',published INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ebook10_chapters(id BIGSERIAL PRIMARY KEY,ebook_id INTEGER NOT NULL REFERENCES ebooks10(id) ON DELETE CASCADE,idx INTEGER NOT NULL,title TEXT DEFAULT '',body TEXT DEFAULT '',UNIQUE(ebook_id,idx));
CREATE TABLE IF NOT EXISTS fun10_items(id BIGSERIAL PRIMARY KEY,author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,kind TEXT NOT NULL DEFAULT 'joke' CHECK(kind IN ('joke','proverb','comic')),title TEXT DEFAULT '',body TEXT DEFAULT '',image_url TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS fun10_likes(item_id INTEGER NOT NULL REFERENCES fun10_items(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(item_id,user_id));
CREATE TABLE IF NOT EXISTS foreign_jobs10(id BIGSERIAL PRIMARY KEY,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,country TEXT DEFAULT '',company TEXT DEFAULT '',salary TEXT DEFAULT '',deadline TEXT DEFAULT '',details TEXT DEFAULT '',contact TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS newsletter10_subscribers(id BIGSERIAL PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS newsletter10_issues(id BIGSERIAL PRIMARY KEY,created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'draft',sent_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS offline10_items(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('post','book','video')),ref_id TEXT NOT NULL,title TEXT DEFAULT '',url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now(),UNIQUE(owner_id,kind,ref_id));

-- Phase 11: studio/design/letters/agreements, deen, qurbani/hajj, menus,
-- clinic/pharmacy, SOS, civic issues, fish market, karaoke/voice, meeting
-- notes, mind maps, kanban, labels, accessibility directory (31 tables).
CREATE TABLE IF NOT EXISTS studio11_scripts(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',text TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS design11_creations(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('thumbnail','logo','card')),title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS letters11_drafts(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT '',title TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS agreements11_drafts(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT '',title TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS deen11_namaz(id BIGSERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT NOT NULL,prayer TEXT NOT NULL CHECK(prayer IN ('fajr','dhuhr','asr','maghrib','isha')),done INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now(),UNIQUE(user_id,date,prayer));
CREATE TABLE IF NOT EXISTS deen11_khatam(id BIGSERIAL PRIMARY KEY,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,total_pages INTEGER NOT NULL DEFAULT 604,per_day INTEGER NOT NULL DEFAULT 20,start_date TEXT NOT NULL DEFAULT '',progress_pages INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS deen11_janaza(id BIGSERIAL PRIMARY KEY,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,mosque TEXT DEFAULT '',area TEXT DEFAULT '',datetime TEXT NOT NULL DEFAULT '',note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS qurbani11_listings(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,area TEXT DEFAULT '',price_per_share REAL NOT NULL DEFAULT 0,shares_total INTEGER NOT NULL DEFAULT 7,contact TEXT DEFAULT '',note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS qurbani11_bookings(id BIGSERIAL PRIMARY KEY,listing_id INTEGER NOT NULL REFERENCES qurbani11_listings(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,shares INTEGER NOT NULL DEFAULT 1,name TEXT DEFAULT '',phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hajj11_packages(id BIGSERIAL PRIMARY KEY,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,agency TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,days INTEGER NOT NULL DEFAULT 0,details TEXT DEFAULT '',contact TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'এজেন্সি জমা দিয়েছে',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS menu11_restaurants(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS menu11_items(id BIGSERIAL PRIMARY KEY,restaurant_id INTEGER NOT NULL REFERENCES menu11_restaurants(id) ON DELETE CASCADE,name TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,category TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS menu11_bookings(id BIGSERIAL PRIMARY KEY,restaurant_id INTEGER NOT NULL REFERENCES menu11_restaurants(id) ON DELETE CASCADE,user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL DEFAULT '',phone TEXT DEFAULT '',people INTEGER NOT NULL DEFAULT 1,datetime TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS clinic11_clinics(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',doctor TEXT DEFAULT '',now_serving INTEGER NOT NULL DEFAULT 0,serving_date TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS clinic11_tokens(id BIGSERIAL PRIMARY KEY,clinic_id INTEGER NOT NULL REFERENCES clinic11_clinics(id) ON DELETE CASCADE,user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL DEFAULT '',phone TEXT DEFAULT '',token_no INTEGER NOT NULL,date TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'waiting',created_at TEXT NOT NULL DEFAULT now(),UNIQUE(clinic_id,date,token_no));
CREATE TABLE IF NOT EXISTS pharmacy11_profiles(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL DEFAULT '',area TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pharmacy11_orders(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,pharmacy_name TEXT DEFAULT '',items_text TEXT NOT NULL DEFAULT '',prescription_media_id TEXT DEFAULT '',address TEXT DEFAULT '',phone TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','ready','delivered','cancelled')),created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sos11_contacts(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,contact_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,name TEXT DEFAULT '',phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sos11_alerts(id BIGSERIAL PRIMARY KEY,sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,lat REAL, lng REAL,note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sos11_alert_recipients(alert_id INTEGER NOT NULL REFERENCES sos11_alerts(id) ON DELETE CASCADE,contact_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT now(),PRIMARY KEY(alert_id,contact_user_id));
CREATE TABLE IF NOT EXISTS issues11(id BIGSERIAL PRIMARY KEY,reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,category TEXT DEFAULT '',area TEXT DEFAULT '',description TEXT DEFAULT '',media_id TEXT DEFAULT '',lat REAL,lng REAL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','resolved')),created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS issues11_upvotes(issue_id INTEGER NOT NULL REFERENCES issues11(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT now(),PRIMARY KEY(issue_id,user_id));
CREATE TABLE IF NOT EXISTS fish11_listings(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,type TEXT NOT NULL CHECK(type IN ('fish','dryfish','boat')),title TEXT NOT NULL,area TEXT DEFAULT '',price REAL NOT NULL DEFAULT 0,unit TEXT DEFAULT '',contact TEXT DEFAULT '',description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS music11_karaoke(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,lyrics TEXT DEFAULT '',media_id TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS voice11_recordings(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',media_id TEXT DEFAULT '',duration REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS notes11_meetings(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',agenda TEXT DEFAULT '',decisions TEXT DEFAULT '',actions TEXT DEFAULT '',shared_with TEXT NOT NULL DEFAULT '[]',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS mind11_maps(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS kanban11_boards(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS kanban11_cards(id BIGSERIAL PRIMARY KEY,board_id INTEGER NOT NULL REFERENCES kanban11_boards(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',column_name TEXT NOT NULL DEFAULT 'করতে হবে',assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,position INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS labels11_designs(id BIGSERIAL PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT now(),updated_at TEXT NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS access11_directory(id BIGSERIAL PRIMARY KEY,submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',service TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT now());

COMMIT;
