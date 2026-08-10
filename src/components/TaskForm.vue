<script setup lang="ts">
import { ref } from 'vue';
import type { CreateTaskInput } from '../types/task';

const emit = defineEmits<{
  submit: [payload: CreateTaskInput];
}>();

const title = ref('');
const description = ref('');
const error = ref('');

function submitForm(): void {
  const normalizedTitle = title.value.trim();
  if (normalizedTitle.length < 2) {
    error.value = 'Tiêu đề phải có ít nhất 2 ký tự.';
    return;
  }

  emit('submit', {
    title: normalizedTitle,
    description: description.value.trim(),
  });

  title.value = '';
  description.value = '';
  error.value = '';
}
</script>

<template>
  <form class="task-form" @submit.prevent="submitForm">
    <h2>Tạo công việc mới</h2>

    <label>
      Tiêu đề
      <input v-model="title" maxlength="120" placeholder="Ví dụ: Hoàn thành bài tập" />
    </label>

    <label>
      Mô tả
      <textarea v-model="description" maxlength="1000" placeholder="Mô tả ngắn"></textarea>
    </label>

    <p v-if="error" class="form-error">{{ error }}</p>
    <button type="submit">Thêm công việc</button>
  </form>
</template>
