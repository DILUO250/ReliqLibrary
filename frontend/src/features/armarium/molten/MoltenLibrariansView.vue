<script setup lang="ts">
/**
 * 藏书阁 · 书库管理员（新版蓝调编目）。
 * 与旧版 SectionPlaceholder 同口径：只显示 department = armarium 的司书，
 * 数据尚未录入时如实显示空态占位，不编造假数据。
 */
</script>

<template>
  <div class="am-page librarians">
    <div class="am-page-heading">
      <div>
        <span class="am-page-heading__eyebrow latin">Librarii repositoriorum / 04</span>
        <h1>书库管理员</h1>
        <p>蓝色核心书页代表研究职能。此页只显示 department 为 armarium 的司书，不混入其他部门成员。</p>
      </div>
      <span class="am-page-heading__index">00</span>
    </div>

    <div class="am-empty">
      <div class="am-empty__mark">人</div>
      <h2>管理员档案尚未编目</h2>
      <p>当前数据库没有 department = armarium 的司书记录。<br />可以从既有司书档案中指派，或新建一位书记官。</p>
      <button type="button" class="am-button am-button--primary" disabled>指派书库管理员</button>
    </div>
  </div>
</template>
