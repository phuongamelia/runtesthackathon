<script setup lang="ts">
import { ref } from 'vue';
import type { Task, UpdateTaskInput } from '../types/task';

const props = defineProps<{ task: Task }>();
const emit = defineEmits<{
  update: [id: string, payload: UpdateTaskInput];
  remove: [id: string];
}>();

const editing = ref(false);
const title = ref(props.task.title);
const description = ref(props.task.description);

function save(): void {
  const normalizedTitle = title.value.trim();
  if (normalizedTitle.length < 2) return;

  emit('update', props.task.id, {
    title: normalizedTitle,
    description: description.value.trim(),
  });
  editing.value = false;
}
</script>

<template>
  <article class="task-card" :class="{ completed: task.completed }">
    <template v-if="editing">
      <input v-model="title" maxlength="120" />
      <textarea v-model="description" maxlength="1000"></textarea>
      <div class="actions">
        <button @click="save">Lưu</button>
        <button class="secondary" @click="editing = false">Hủy</button>
      </div>
    </template>

    <template v-else>
      <div class="task-main">
        <input
          type="checkbox"
          :checked="task.completed"
          :aria-label="`Đánh dấu ${task.title}`"
          @change="emit('update', task.id, { completed: !task.completed })"
        />
        <div>
          <h3>{{ task.title }}</h3>
          <p>{{ task.description || 'Không có mô tả' }}</p>
        </div>
      </div>
      <div class="actions">
        <button class="secondary" @click="editing = true">Sửa</button>
        <button class="danger" @click="emit('remove', task.id)">Xóa</button>
      </div>
    </template>
  </article>
</template>
