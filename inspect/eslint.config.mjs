import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * 第 36 轮（Vite 迁移）：eslint-config-next 退役，换 typescript-eslint +
 * eslint-plugin-react-hooks 平等替代（react-compiler 规则原 Next 配置下本就
 * 关闭，见 rules 区）；全部历史豁免规则原样保留，保证双零门槛基线不变。
 */
const eslintConfig = tseslint.config(
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'dist/**',
      'out/**',
      'build/**',
      'scripts/**',
      'examples/**',
      'skills',
      'upload/**',
      'download/**',
      'tool-results/**',
      'public/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'off',
    },
  },
  {
    rules: {
      // TypeScript rules
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/prefer-as-const': 'off',

      // React rules
      'react/no-unescaped-entities': 'off',
      'react/display-name': 'off',
      'react/prop-types': 'off',

      // General JavaScript rules
      'prefer-const': 'off',
      'no-unused-vars': 'off',
      /* no-useless-assignment：ESLint v10 新增 recommended 核心规则，原 Next 基线
          （eslint-config-next 不含 js.configs.recommended）从未启用——为保持历史
          双零基线语义（样条二分求值器等源码镜像代码的初始化形），本轮豁免。 */
      'no-useless-assignment': 'off',
      'no-console': 'off',
      'no-debugger': 'off',
      'no-empty': 'off',
      'no-irregular-whitespace': 'off',
      'no-case-declarations': 'off',
      'no-fallthrough': 'off',
      'no-mixed-spaces-and-tabs': 'off',
      'no-redeclare': 'off',
      'no-undef': 'off',
      'no-unreachable': 'off',
      'no-useless-escape': 'off',
    },
  }
);

export default eslintConfig;
