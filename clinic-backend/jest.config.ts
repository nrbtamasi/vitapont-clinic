import type { Config } from 'jest';
import { pathsToModuleNameMapper } from 'ts-jest';
import ts from 'typescript';

// Path aliases (e.g. the ones added by `nest g library`) live in tsconfig.json,
// so they are read from there instead of being duplicated here.
const { config: tsconfig } = ts.readConfigFile(
  './tsconfig.json',
  ts.sys.readFile,
);
const paths = tsconfig?.compilerOptions?.paths ?? {};

// FONTOS: a NestJS 12 csomagjai csak ES modulként érhetők el, a tesztek viszont CommonJS-re
// fordulnak. A Jest 30 Node 24.9+ alatt natívan be tudja tölteni őket (require(esm)), de ehhez a
// Node-ot --experimental-vm-modules kapcsolóval kell indítani - ezt a package.json "test" scriptjei
// teszik meg, ezért a teszteket mindig `npm test` / `npm run test:e2e` paranccsal futtasd.
const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  moduleNameMapper: pathsToModuleNameMapper(paths, { prefix: '<rootDir>/' }),
  collectCoverageFrom: [
    'src/**/*.(t|j)s',
    'libs/**/*.(t|j)s',
    'apps/**/*.(t|j)s',
  ],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
  // A tesztek a rendelő időzónájában (Europe/Budapest) futnak, mint az alkalmazás
  setupFiles: ['<rootDir>/test/setup-timezone.ts'],
};

export default config;
