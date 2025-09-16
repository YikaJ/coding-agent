// 复杂活动报名流程 Page.js（小程序环境）

Page({
  data: {
    step: 1, // 当前步骤
    // 业务含义步骤标题（供 UI 展示使用）
    stepTitles: {
      1: '填写资料',
      2: '选择参与活动',
      3: '确认信息',
      4: '完成报名'
    } as Record<number, string>,
    currentTitle: '填写资料',
    form: {
      name: '',
      phone: '',
      email: '',
      gender: '',
      age: '',
      activity: '',
      agree: false,
      extra: ''
    },
    activities: [
      { id: 1, name: '户外拓展' },
      { id: 2, name: '编程马拉松' },
      { id: 3, name: '美食体验' }
    ],
    genders: ['男', '女', '其他'],
    submitting: false,
    submitted: false,
    error: ''
  },

  // 输入处理
  onInput(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({
      [`form.${field}`]: e.detail.value
    });
  },

  onRadioChange(e) {
    this.setData({
      'form.gender': e.detail.value
    });
  },

  onPickerChange(e) {
    const idx = e.detail.value;
    this.setData({
      'form.activity': this.data.activities[idx].name
    });
  },

  onAgreeChange(e) {
    this.setData({
      'form.agree': e.detail.value.length > 0
    });
  },

  // 下一步
  nextStep() {
    if (this.data.step === 1) {
      if (!this.validateStep1()) return;
      this.setData({ step: 2, currentTitle: this.data.stepTitles[2], error: '' });
    } else if (this.data.step === 2) {
      if (!this.validateStep2()) return;
      this.setData({ step: 3, currentTitle: this.data.stepTitles[3], error: '' });
    }
  },

  // 上一步
  prevStep() {
    if (this.data.step > 1) {
      const prev = this.data.step - 1;
      this.setData({ step: prev, currentTitle: this.data.stepTitles[prev], error: '' });
    }
  },

  // 校验第一步
  validateStep1() {
    const { name, phone, gender } = this.data.form;
    if (!name) {
      this.setData({ error: '请输入姓名' });
      return false;
    }
    if (!phone || !/^1\d{10}$/.test(phone)) {
      this.setData({ error: '请输入有效的手机号' });
      return false;
    }
    if (!gender) {
      this.setData({ error: '请选择性别' });
      return false;
    }
    return true;
  },

  // 校验第二步
  validateStep2() {
    const { age, activity, agree } = this.data.form;
    if (!age || isNaN(Number(age)) || Number(age) < 0) {
      this.setData({ error: '请输入有效年龄' });
      return false;
    }
    if (!activity) {
      this.setData({ error: '请选择活动' });
      return false;
    }
    if (!agree) {
      this.setData({ error: '请同意活动协议' });
      return false;
    }
    return true;
  },

  // 提交报名
  async submit() {
    if (this.data.submitting) return;
    if (!this.validateStep2()) return;
    this.setData({ submitting: true, error: '' });
    try {
      // 模拟异步请求
      await new Promise((resolve) => setTimeout(resolve, 1500));
      // 假设成功
      this.setData({ submitted: true, step: 4, currentTitle: this.data.stepTitles[4] });
    } catch (e) {
      this.setData({ error: '报名失败，请稍后重试' });
    } finally {
      this.setData({ submitting: false });
    }
  },

  // 重置报名
  resetForm() {
    this.setData({
      step: 1,
      currentTitle: '填写资料',
      form: {
        name: '',
        phone: '',
        email: '',
        gender: '',
        age: '',
        activity: '',
        agree: false,
        extra: ''
      },
      submitted: false,
      error: ''
    });
  }
});


