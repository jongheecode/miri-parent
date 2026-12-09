import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { api, ApiError, type ChildView, type Closet, type Missions, type Shop } from '@/api';
import MissionsScreen from '@/app/missions';
import ShopScreen from '@/app/shop';
import ClosetScreen from '@/app/closet';

let mockParams: { kind?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/api', () => ({
  ...(jest.requireActual('@/api') as object),
  api: {
    me: jest.fn(),
    child: jest.fn(),
    missions: jest.fn(),
    answerQuestion: jest.fn(),
    sendNote: jest.fn(),
    confirmSelfie: jest.fn(),
    deleteSelfie: jest.fn(),
    uploadSelfie: jest.fn(),
    shop: jest.fn(),
    closet: jest.fn(),
    buyCloth: jest.fn(),
    wear: jest.fn(),
    buy: jest.fn(),
  },
}));
const mocked = api as unknown as Record<string, jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

const base: Missions = {
  kong: 0,
  couple: true,
  question: '나에게 처음 반했던 순간은?',
  photo: null,
  photoMine: false,
  missions: [
    {
      id: 'question',
      title: '오늘의 질문에 둘 다 답하기',
      reward: 30,
      done: false,
      mine: null,
      partner: null,
      partnerDone: true,
    },
    {
      id: 'selfie',
      title: '같이 찍은 사진 올리기',
      reward: 20,
      done: false,
      mine: null,
      partner: null,
      partnerDone: false,
    },
    {
      id: 'note',
      title: '서로에게 고마운 점 한마디',
      reward: 10,
      done: false,
      mine: null,
      partner: null,
      partnerDone: false,
    },
  ],
};

describe('커플 미션', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('질문에 답하면 둘의 답이 열리고 콩이 늘어난다', async () => {
    mocked.missions.mockResolvedValue(base);
    mocked.answerQuestion.mockResolvedValue({
      ...base,
      kong: 30,
      missions: [
        { ...base.missions[0], done: true, mine: '웃는 모습', partner: '목소리' },
        ...base.missions.slice(1),
      ],
    });
    await render(<MissionsScreen />);
    expect(await screen.findByText('나에게 처음 반했던 순간은?')).toBeTruthy();
    expect(screen.getByText('짝꿍은 이미 썼어요. 나도 쓰면 서로의 글이 열려요.')).toBeTruthy();
    await act(async () => {
      await fireEvent.changeText(screen.getByLabelText('내 답 쓰기'), '웃는 모습');
    });
    await act(async () => {
      await fireEvent.press(screen.getAllByText('보내기')[0]);
    });
    expect(await screen.findByText('목소리')).toBeTruthy();
    expect(mocked.answerQuestion).toHaveBeenCalledWith('웃는 모습');
    expect(screen.getByText('콩 30개 받음')).toBeTruthy();
    expect(screen.getByLabelText('가족 지갑 콩 30개')).toBeTruthy();
  });

  test('짝꿍이 올린 사진을 보면 확인할 수 있다', async () => {
    mocked.missions.mockResolvedValue({ ...base, photo: 'data:image/png;base64,AA' });
    mocked.confirmSelfie.mockResolvedValue({ ...base, kong: 20 });
    await render(<MissionsScreen />);
    await act(async () => {
      await fireEvent.press(await screen.findByText('사진 봤어요'));
    });
    expect(await screen.findByLabelText('가족 지갑 콩 20개')).toBeTruthy();
  });
});

const child = { id: 1, name: '하린', ageYears: 5 } as ChildView;
const shop: Shop = {
  kong: 30,
  open: true,
  left: 2,
  wanted: { id: 'icecream', name: '아이스크림', price: 25 },
  line: '이거 사 줘! 아이스크림!',
  items: [
    { id: 'jelly', name: '곰돌이 젤리', price: 10 },
    { id: 'icecream', name: '아이스크림', price: 25 },
  ],
  budget: 15,
  kind: 'STORE',
  title: '동네 편의점',
  minAge: 3,
  soothed: false,
};

describe('같이 장 보기', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mocked.me.mockResolvedValue({ childId: 1 });
    mocked.child.mockResolvedValue(child);
  });

  test('아이가 조르고, 다른 걸 권하면 그걸 산다', async () => {
    mocked.shop.mockResolvedValue(shop);
    mocked.buy.mockResolvedValue({
      kong: 20,
      bought: shop.items[0],
      line: '곰돌이 젤리? 좋아! 이것도 맛있겠다.',
    });
    await render(<ShopScreen />);
    expect(await screen.findByText('이거 사 줘! 아이스크림!')).toBeTruthy();
    expect(screen.getByText('하린이가 아이스크림을 골랐어요 (콩 25)')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText('다른 걸 권하기'));
    });
    await act(async () => {
      await fireEvent.press(screen.getByText('곰돌이 젤리  콩 10'));
    });
    expect(await screen.findByText('곰돌이 젤리를 샀어요')).toBeTruthy();
    expect(mocked.buy).toHaveBeenCalledWith(1, 'SUGGEST', 'jelly', 'STORE');
    expect(screen.getByText('곰돌이 젤리? 좋아! 이것도 맛있겠다.')).toBeTruthy();
  });

  test('콩이 모자라면 알려 준다', async () => {
    mocked.shop.mockResolvedValue(shop);
    mocked.buy.mockRejectedValue(new ApiError(409, ''));
    await render(<ShopScreen />);
    await act(async () => {
      await fireEvent.press(await screen.findByText('그래, 사 줄게'));
    });
    expect(await screen.findByText('콩이 모자라요. 미션을 하면 콩을 모을 수 있어요.')).toBeTruthy();
  });

  test('서점으로 들어오면 서점 물건을 보고, 서점으로 산다', async () => {
    mockParams = { kind: 'books' };
    mocked.shop.mockResolvedValue({
      ...shop,
      kind: 'BOOKS',
      title: '서점',
      minAge: 4,
      wanted: { id: 'picturebook', name: '공룡 그림책', price: 20 },
      line: '이거 사 줘! 공룡 그림책!',
    });
    mocked.buy.mockResolvedValue({ kong: 10, bought: null, line: '알았어... 다음에 사 줘.' });
    await render(<ShopScreen />);
    expect(await screen.findByText('이거 사 줘! 공룡 그림책!')).toBeTruthy();
    expect(mocked.shop).toHaveBeenCalledWith(1, 'BOOKS');
    await act(async () => {
      await fireEvent.press(screen.getByText('오늘은 안 돼'));
    });
    expect(mocked.buy).toHaveBeenCalledWith(1, 'NO', undefined, 'BOOKS');
  });

  test('열두 살이 넘으면 장난감 가게는 졸업이다', async () => {
    mockParams = { kind: 'TOYS' };
    mocked.child.mockResolvedValue({ ...child, ageYears: 13 });
    mocked.shop.mockResolvedValue({
      ...shop,
      kind: 'TOYS',
      title: '장난감 가게',
      minAge: 1,
      open: false,
    });
    await render(<ShopScreen />);
    expect(await screen.findByText('이제 장난감 가게는 졸업했어요')).toBeTruthy();
  });

  test('세 살 전에는 같이 못 온다', async () => {
    mocked.child.mockResolvedValue({ ...child, ageYears: 2 });
    mocked.shop.mockResolvedValue({ ...shop, open: false });
    await render(<ShopScreen />);
    expect(await screen.findByText('3살부터 같이 올 수 있어요')).toBeTruthy();
  });
});

const closet: Closet = {
  kong: 40,
  wearing: null,
  teen: false,
  baseShirt: '#8FA8E0',
  items: [
    { id: 'yellow', name: '노란 티셔츠', price: 30, shirt: '#F2C14E', owned: false },
    { id: 'white', name: '하얀 셔츠', price: 60, shirt: '#F4F1EA', owned: false },
  ],
};

describe('백화점 옷 가게', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.me.mockResolvedValue({ childId: 1 });
    mocked.child.mockResolvedValue(child);
  });

  test('입혀 보고 사 주면 아이가 반응하고 옷장에 남는다', async () => {
    mocked.closet.mockResolvedValue(closet);
    mocked.buyCloth.mockResolvedValue({
      closet: {
        ...closet,
        kong: 10,
        wearing: 'yellow',
        items: [{ ...closet.items[0], owned: true }, closet.items[1]],
      },
      line: '와! 노란 티셔츠! 나 이거 제일 좋아!',
    });
    await render(<ClosetScreen />);
    await act(async () => {
      await fireEvent.press(await screen.findByLabelText('하얀 셔츠, 콩 60'));
    });
    expect(screen.getByText('콩 60개로 사 주기')).toBeTruthy(); // 콩이 모자라 못 산다
    await act(async () => {
      await fireEvent.press(screen.getByLabelText('노란 티셔츠, 콩 30'));
    });
    await act(async () => {
      await fireEvent.press(screen.getByText('콩 30개로 사 주기'));
    });
    expect(mocked.buyCloth).toHaveBeenCalledWith(1, 'yellow');
    expect(screen.getByText('와! 노란 티셔츠! 나 이거 제일 좋아!')).toBeTruthy();
    expect(screen.getByText('입고 있어요')).toBeTruthy();
    expect(screen.getByText('원래 옷으로 갈아입히기')).toBeTruthy();
  });
});
