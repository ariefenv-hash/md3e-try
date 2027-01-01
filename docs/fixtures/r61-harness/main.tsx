/** 第 61 轮浏览器验收夹具：只渲染 drop-in 组件，不引入任何官方 Web 组件。 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../../drop-in/aosp/dynamicColor';
import { AospRippleSurface } from '../../../drop-in/components/AospRippleSurface';
import { SplitButtonDemo } from '../../../drop-in/components/SplitButtonDemo';
import { MaterialButtonGroupDemo } from '../../../drop-in/components/MaterialButtonGroupDemo';

const theme = buildM3Theme('#6750A4', 'expressive', false);
(window as unknown as { __R61_THEME__: typeof theme }).__R61_THEME__ = theme;

createRoot(document.getElementById('root')!).render(
  <div>
    <div data-r61="split"><SplitButtonDemo theme={theme} /></div>
    <div data-r61="group"><MaterialButtonGroupDemo theme={theme} /></div>
    <div data-r61="direct">
      <AospRippleSurface role="button" tabIndex={0} ariaLabel="直接用例"
        ariaPressed={false} ariaExpanded={false} ariaChecked={false}
        maskRadius={16} style={{ borderRadius: '16px', padding: 12 }}>
        <span>直接用例</span>
      </AospRippleSurface>
    </div>
  </div>
);
