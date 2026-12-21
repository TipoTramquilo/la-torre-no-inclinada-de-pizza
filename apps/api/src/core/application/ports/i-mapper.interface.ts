/**
 * Puerto generico de mapeo
 *
 * El mismo contrato sirve en cualquier capa: infraestructura (fila/payload
 * externo -> read model/dominio) y aplicacion (dominio -> response)
 */
export interface IMapper<I, O> {
  map(input: I): O;
}
