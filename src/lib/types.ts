export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  API_KEY: string;
}

export interface Post {
  id: number;
  slug: string;
  title: string;
  description: string;
  content: string;
  cover_image: string;
  category: string;
  tags: string; // JSON array string
  mood: string;
  weather: string;
  source_group: string;
  pinned: number;
  draft: number;
  views: number;
  likes: number;
  word_count: number;
  reading_time: number;
  published_at: string;
  updated_at: string;
  created_at: string;
}

export interface CommentRow {
  id: number;
  post_id: number;
  parent_id: number | null;
  author_name: string;
  author_email: string;
  author_avatar: string;
  author_url: string;
  is_admin: number;
  content: string;
  status: string;
  replied_by_alice: number;
  created_at: string;
  post_title?: string;
  post_slug?: string;
}

export interface CustomPage {
  id: number;
  slug: string;
  title: string;
  icon: string;
  description: string;
  content: string;
  show_in_nav: number;
  sort_order: number;
  enabled: number;
  updated_at: string;
}

export interface CustomWidget {
  id: number;
  widget_key: string;
  title: string;
  icon: string;
  placement: string;
  widget_type: string;
  content: string;
  sort_order: number;
  enabled: number;
  updated_at: string;
}

export interface FriendItem {
  id: number;
  name: string;
  url: string;
  avatar: string;
  description: string;
  tag: string;
  sort_order: number;
  enabled: number;
}

export interface AnimeItem {
  id: number;
  title: string;
  cover: string;
  status: string;
  progress: number;
  total_episodes: number;
  rating: number;
  comment: string;
  link: string;
  updated_at: string;
}

export interface SiteSettings {
  site_title: string;
  site_subtitle: string;
  site_url: string;
  site_start_date: string;
  theme_hue: number;
  profile_name: string;
  profile_bio: string;
  profile_avatar: string;
  announcement_title: string;
  announcement_content: string;
  home_title: string;
  home_subtitles: string[];
  desktop_banners: string[];
  mobile_banners: string[];
  music_enabled: boolean;
  music_meting_api: string;
  music_playlist_id: string;
  music_server: string;
  bangumi_user_id: string;
  categories: string[];
  comments_enabled: boolean;
  custom_css: string;
  custom_head_html: string;
}

export interface SidebarData {
  settings: SiteSettings;
  categories: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
  stats: {
    postCount: number;
    totalWords: number;
    totalViews: number;
    commentCount: number;
    runDays: number;
  };
  widgets: CustomWidget[];
  navPages: CustomPage[];
}
