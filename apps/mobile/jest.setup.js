/* global jest */
// Reanimated 4.7의 공식 mock이 jest-expo(네이티브 진입점)에서 초기화 중 죽는다.
// 앱이 쓰는 API만 즉시 끝나는 애니메이션으로 흉내 낸다.
// ponytail: 새 Reanimated API를 쓰면 여기에 추가. 공식 mock이 고쳐지면 이 파일 대신 require('react-native-reanimated/mock')
jest.mock('react-native-reanimated', () => {
  const RN = require('react-native');
  const builder = () => {
    const b = new Proxy({}, { get: () => () => b });
    return b;
  };
  const strip = (C) => {
    const Comp = ({ entering, exiting, layout, ...props }) =>
      require('react').createElement(C, props);
    return Comp;
  };
  const done = (v) => (typeof v === 'number' || typeof v === 'string' ? v : 0);
  const Animated = {
    View: strip(RN.View),
    Text: strip(RN.Text),
    Image: strip(RN.Image),
    ScrollView: strip(RN.ScrollView),
  };
  const ease = () => (t) => t;
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: (v) => require('react').useRef({ value: v }).current,
    useAnimatedStyle: (fn) => fn(),
    withTiming: (v) => done(v),
    withDelay: (_d, v) => v,
    withRepeat: (v) => v,
    withSequence: (...vs) => vs[vs.length - 1],
    withSpring: (v) => done(v),
    runOnJS: (fn) => fn,
    useReducedMotion: () => false,
    Easing: {
      linear: (t) => t,
      ease: (t) => t,
      quad: (t) => t,
      bezier: ease,
      in: ease,
      out: ease,
      inOut: ease,
    },
    ZoomIn: builder(),
    FadeInDown: builder(),
    FadeIn: builder(),
    FadeOut: builder(),
  };
});
