-- ============================================================
-- BFF成都旅行 | Supabase 免费云端三人同步 数据库安全配置脚本
-- 使用方法：
-- 1. 登录 https://supabase.com 创建免费项目
-- 2. 在左侧菜单点击 SQL Editor -> New query
-- 3. 把下面整段代码复制进去，把 3 个邮箱改成你们三人的真实邮箱
-- 4. 点击 Run 即可完成安全权限设置！
-- ============================================================

-- 1. 建立旅行数据表
create table if not exists public.trip_state (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 2. 开启行级安全保护（RLS）：未授权的陌生人完全无法读取或修改！
alter table public.trip_state enable row level security;

-- 3. 只允许 Pei Kiak、Chun Lei、Suki 三人的邮箱读取和修改
-- 【请务必把下面三个示例邮箱改成你们三人的真实登录邮箱】
drop policy if exists "Only 3 BFF members can access trip" on public.trip_state;

create policy "Only 3 BFF members can access trip"
on public.trip_state
for all
to authenticated
using (
  lower(auth.jwt() ->> 'email') in (
    'peikiak@example.com',
    'chunlei@example.com',
    'suki@example.com'
  )
)
with check (
  lower(auth.jwt() ->> 'email') in (
    'peikiak@example.com',
    'chunlei@example.com',
    'suki@example.com'
  )
);

-- 4. 开启实时同步（Realtime），一人修改另外两人立刻看到
alter publication supabase_realtime add table public.trip_state;
