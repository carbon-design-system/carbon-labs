# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.31.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.30.0...%40carbon-labs%2Freact-feedback%400.31.0) (2026-12-26)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.30.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.29.0...%40carbon-labs%2Freact-feedback%400.30.0) (2026-12-24)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.29.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.28.0...%40carbon-labs%2Freact-feedback%400.29.0) (2026-12-24)

### Features

* **v12:** update the table and card components and link hover colors ([#1602](https://github.com/carbon-design-system/carbon-labs/issues/1602)) ([b6a2141](https://github.com/carbon-design-system/carbon-labs/commit/b6a2141bfda08df4667c128af6afbeb313f43651))


# [0.28.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.27.0...%40carbon-labs%2Freact-feedback%400.28.0) (2026-12-24)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.27.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.26.0...%40carbon-labs%2Freact-feedback%400.27.0) (2026-12-18)

### Features

* **v12-motion:** take the motion level in place of the boolean reduced ([#1593](https://github.com/carbon-design-system/carbon-labs/issues/1593)) ([7f1a349](https://github.com/carbon-design-system/carbon-labs/commit/7f1a34933d663f0733322783ae227b32106b3124))


# [0.26.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.25.0...%40carbon-labs%2Freact-feedback%400.26.0) (2026-12-18)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.25.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.24.0...%40carbon-labs%2Freact-feedback%400.25.0) (2026-12-17)

### Features

* **v12:** update the overlays, the feedback and status components and the motion icons ([#1590](https://github.com/carbon-design-system/carbon-labs/issues/1590)) ([10e9d39](https://github.com/carbon-design-system/carbon-labs/commit/10e9d39dd1795d2b8a88d0f4e3606ab2cd422168))


# [0.24.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.23.0...%40carbon-labs%2Freact-feedback%400.24.0) (2026-12-17)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.23.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.22.0...%40carbon-labs%2Freact-feedback%400.23.0) (2026-12-17)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.22.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.21.0...%40carbon-labs%2Freact-feedback%400.22.0) (2026-12-16)

### Features

* **v12-motion:** move to carbon-motion 0.3.0 and add the motion signal ([#1585](https://github.com/carbon-design-system/carbon-labs/issues/1585)) ([82ba357](https://github.com/carbon-design-system/carbon-labs/commit/82ba357aae452f51dba661f1febc4b627215336e))


# [0.21.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.20.0...%40carbon-labs%2Freact-feedback%400.21.0) (2026-12-09)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.20.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.19.0...%40carbon-labs%2Freact-feedback%400.20.0) (2026-12-09)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.19.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.18.0...%40carbon-labs%2Freact-feedback%400.19.0) (2026-12-08)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.18.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.17.0...%40carbon-labs%2Freact-feedback%400.18.0) (2026-11-13)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.17.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.16.0...%40carbon-labs%2Freact-feedback%400.17.0) (2026-11-12)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.16.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.15.0...%40carbon-labs%2Freact-feedback%400.16.0) (2026-11-12)

* feat(menu)!: move SplitButton into Menu as ComboButton (#1504) ([fd01143](https://github.com/carbon-design-system/carbon-labs/commit/fd0114342c8a5daadfba3b353a2582a012b90aa9)), closes [#1504](https://github.com/carbon-design-system/carbon-labs/issues/1504)

### BREAKING CHANGES

* the @carbon-labs/react-split-button package is removed.
  SplitButton is now ComboButton in @carbon-labs/react-menu, with no alias:
  SplitButtonProps, SplitButtonKinds, SplitButtonSizes, SplitButtonVariants
  and their types are ComboButton's, and its class is cds-combo-button.
  OverflowMenu's trigger is named by its tooltip (aria-labelledby) instead
  of aria-label.

  * chore(v12-menu): mark the variant props the departures registry lists

  Menu's variant-prop mark sat above corners after corners moved in; it
  now sits on variant. OverflowMenu's new variant prop gets its mark too.

  * chore(v12-import): list ComboButton's departures where it lives

  The registry named SplitButton, which is gone; its departure from
  Carbon's ComboButton is listed under the file in the menu package.

  * chore: regenerate the lane's generated files


# [0.15.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.14.0...%40carbon-labs%2Freact-feedback%400.15.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.14.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.13.0...%40carbon-labs%2Freact-feedback%400.14.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.13.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.12.0...%40carbon-labs%2Freact-feedback%400.13.0) (2026-11-11)

### Features

* **v12:** only the v12 themes, with v12 zones and surface tokens ([#1489](https://github.com/carbon-design-system/carbon-labs/issues/1489)) ([6d03269](https://github.com/carbon-design-system/carbon-labs/commit/6d03269f97e98a9b127da062fe9ee4642154c103)), closes [#f4f4f4](https://github.com/carbon-design-system/carbon-labs/issues/f4f4f4)


# [0.12.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.11.0...%40carbon-labs%2Freact-feedback%400.12.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.11.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.10.0...%40carbon-labs%2Freact-feedback%400.11.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.10.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.9.0...%40carbon-labs%2Freact-feedback%400.10.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.9.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.8.0...%40carbon-labs%2Freact-feedback%400.9.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.8.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.7.0...%40carbon-labs%2Freact-feedback%400.8.0) (2026-11-11)

### Features

* **v12-import:** a departures registry, and the marks it places ([#1477](https://github.com/carbon-design-system/carbon-labs/issues/1477)) ([da48f6d](https://github.com/carbon-design-system/carbon-labs/commit/da48f6d5c0f5a943110ff482d85e80800bde4ea1))


# [0.7.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.6.0...%40carbon-labs%2Freact-feedback%400.7.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.6.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.5.0...%40carbon-labs%2Freact-feedback%400.6.0) (2026-11-11)

**Note:** Version bump only for package @carbon-labs/react-feedback





# [0.5.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.4.0...%40carbon-labs%2Freact-feedback%400.5.0) (2026-11-10)

### Features

* **react:** the v12 content, layouts, patterns and chat stack, waves 6-8 ([#1467](https://github.com/carbon-design-system/carbon-labs/issues/1467)) ([2176069](https://github.com/carbon-design-system/carbon-labs/commit/21760691f0e41a7e965193757f58e731e8174b57))


# [0.4.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.3.0...%40carbon-labs%2Freact-feedback%400.4.0) (2026-11-10)

### Features

* **react:** the v12 form controls and overlays, wave 5 ([#1465](https://github.com/carbon-design-system/carbon-labs/issues/1465)) ([87172a9](https://github.com/carbon-design-system/carbon-labs/commit/87172a9be29d16f668d211db2280f9fcf488eef4))


# [0.3.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.2.0...%40carbon-labs%2Freact-feedback%400.3.0) (2026-11-10)

### Features

* **react:** the v12 controls, wave 4 ([#1462](https://github.com/carbon-design-system/carbon-labs/issues/1462)) ([0303db9](https://github.com/carbon-design-system/carbon-labs/commit/0303db98af6a4c1ac5338b777c4fec3dd8386f07))


# [0.2.0](https://github.com/carbon-design-system/carbon-labs/compare/%40carbon-labs%2Freact-feedback%400.1.0...%40carbon-labs%2Freact-feedback%400.2.0) (2026-11-10)

**Note:** Version bump only for package @carbon-labs/react-feedback





# 0.1.0 (2026-11-10)

### Features

* **react:** the v12 feedback and loading, wave 2 ([#1460](https://github.com/carbon-design-system/carbon-labs/issues/1460)) ([080b1b2](https://github.com/carbon-design-system/carbon-labs/commit/080b1b27b08a747102e03405e923502ba5b657bb))
