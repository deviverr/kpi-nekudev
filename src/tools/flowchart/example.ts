/** Default program of the flowchart tool: read n, sum 1..n with a for loop, print. */
export const DEFAULT_CODE = `#include <stdio.h>

int main(void) {
    int n;
    printf("n = ");
    scanf("%d", &n);
    int s = 0;
    for (int i = 1; i <= n; i++) {
        s += i;
    }
    printf("S = %d\\n", s);
    return 0;
}
`;
