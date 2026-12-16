# Next Fit Memory Allocation Simulator

An interactive, animated simulation of the **Next Fit memory allocation algorithm** from operating systems. Memory is drawn as a circle, so you can watch each search pick up where the last one stopped and wrap around to the start.

![The simulator partway through the textbook example](docs/screenshot.png)

## Getting started

1. Download the project: select **Code**, then **Download ZIP**, and extract it. You can also clone the repository.
2. Open `index.html` in your browser.

There is nothing to install or build, and it works offline.

## How Next Fit works

Next Fit places each process in the first block that is large enough, but it does not restart from the first block every time. A pointer remembers where to continue. For each process:

1. Start at the block the pointer is on.
2. If the block is large enough, place the process there.
3. If not, move to the next block. After the last block, wrap around to Block 1.
4. If every block has been checked and none fits, the process has to wait.

## Two ways to divide memory

| Mode | After a process is placed |
| --- | --- |
| **Variable partitions** | The leftover space stays free for other processes. The pointer stays on the same block. |
| **Fixed partitions** | Each block holds one process and the leftover space is wasted. The pointer moves to the following block. |

The textbook example has blocks of 100, 500, 200, 300 and 600 KB:

| Process | Size | Variable partitions | Fixed partitions |
| --- | --- | --- | --- |
| P1 | 212 KB | Block 2 | Block 2 |
| P2 | 417 KB | Block 5 | Block 5 |
| P3 | 112 KB | Block 5 | Block 3 |
| P4 | 426 KB | Waits | Waits |

## Features

- Step-by-step animation of every block check, with a one-sentence explanation
- Circular memory map with a marker for where the next search starts
- The algorithm's steps, highlighted as they run
- Allocation table with the block and number of checks for each process
- Built-in examples, or your own values: 2 to 10 blocks and up to 12 processes
- Responsive layout, keyboard controls and support for reduced motion

## Controls

| Action | Key |
| --- | --- |
| Play or pause | `Space` |
| Next step | `→` |
| Previous step | `←` |
| Restart | `R` |

Every action also has an on-screen button. Drag the slider to jump to any step, and use the buttons beside it to change the speed.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Layout, liquid glass styling and transitions |
| `nextfit.js` | The Next Fit algorithm and input checks, independent of the page |
| `ring.js` | Draws the circular memory map |
| `app.js` | Playback, controls and state |
| `test/nextfit.test.js` | Algorithm tests |

## Running the tests

The tests use the test runner built into [Node.js](https://nodejs.org/) (version 18 or later), with no packages to install.

```sh
node --test test/nextfit.test.js
```

They cover both partition modes, wrap-around, resuming from the pointer, processes that do not fit and invalid input.

## Privacy

The simulator runs entirely in your browser. It makes no network requests and does not store or collect any data.

## Related project

[FIFO Page Replacement Simulator](https://github.com/sujaysrd-byte/fifo-page-replacement-simulator)

## License

Released under the [MIT License](LICENSE).
